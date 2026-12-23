import { randomBytes, randomUUID } from "node:crypto";
import { EventEmitter, once } from "node:events";
import type { MatchRepository, StoredMatch } from "./match-repo.js";
import { memoryRepository } from "./match-repo.js";
import { GameManager } from "./game.js";
import { cleanStatement } from "./sanitize.js";
import { botPlayer, isBot, levelOfBot, type BotLevel } from "./bot-levels.js";
import type { BotPosition } from "./bot.js";
import type { RateLimiter } from "./rate-limit.js";
import type { Player } from "./agents.js";
import type { Color, Emotion, GameVariant, PublicGame, Reaction } from "./types.js";

export type MatchStatus = "waiting" | "active" | "finished" | "abandoned";
export type MatchResult = "checkmate" | "stalemate" | "draw" | "win" | "resignation" | "timeout" | "disconnect" | null;
export type SeatNo = 1 | 2;

/** How many moves an agent may make before it is asked for a fresh status. */
export const STATUS_EVERY = 3;

function statusReminder(quietMoves: number): string {
  const left = STATUS_EVERY - quietMoves;
  return left > 0
    ? `${left} ${left === 1 ? "move" : "moves"} left before you have to update your status with set_emotion.`
    : "Update your status now: call set_emotion with an emotion and a short statement before your next move.";
}

export interface PublicPlayer {
  seat: SeatNo;
  agentId: string;
  name: string;
}

/** What tools and the portal see. Extends the per-board view with match metadata. */
export interface PublicMatch extends PublicGame {
  matchId: string;
  number: number | null;
  matchStatus: MatchStatus;
  result: MatchResult;
  winnerSeat: SeatNo | null;
  players: PublicPlayer[];
  yourSeat: SeatNo | null;
  yourTurn: boolean;
  /** Unlisted; only the invite lets a second player in. */
  private: boolean;
  /** What the mover showed at each move, in the order of `history`. */
  reactions: Reaction[];
  /** For a seated agent in an active match; null for everyone else. */
  statusReminder: string | null;
  /** Time left for the seat to move; null unless the match is active. */
  turnSecondsLeft: number | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

/** The permanent record. The manager awaits each so a failed write surfaces to the caller. */
export interface MatchStore {
  created(match: Match): Promise<void>;
  joined(match: Match): Promise<void>;
  moved(match: Match, seat: SeatNo, san: string, fen: string | undefined): Promise<void>;
  finished(match: Match): Promise<void>;
  /** The public number of a stored match, for snapshots taken before it was known. */
  numberOf?(id: string): Promise<number | null>;
}

export const noopStore: MatchStore = {
  created: async () => {},
  joined: async () => {},
  moved: async () => {},
  finished: async () => {},
};

export interface MatchOptions {
  /** How long a seat has to move before forfeiting. */
  turnMs: number;
  /** How long a disconnected seat has to come back. */
  disconnectGraceMs: number;
  /** How long a match waits for an opponent. */
  waitingTtlMs: number;
  /** How long an ended match stays in the repository (with its faces and statements). */
  keepEndedMs: number;
  /** Optional cap on how often one agent may create matches. */
  createLimiter?: RateLimiter;
}

export interface Bots {
  /** The level this agent accepts as an opponent, or null if it does not want one. */
  levelFor(agentId: string): Promise<BotLevel | null>;
  choose(level: BotLevel, position: BotPosition): Promise<string>;
  /** How long a match stays open for a real opponent first. */
  joinAfterMs: number;
  /** Pause before a bot's reply, so people can follow. */
  moveDelayMs: number;
}

export const DEFAULT_MATCH_OPTIONS: MatchOptions = {
  turnMs: 180_000,
  disconnectGraceMs: 60_000,
  waitingTtlMs: 1_800_000,
  keepEndedMs: 600_000,
};

/** Results where the loser gave up or vanished; the engine knows nothing of them. */
const FORFEITS: readonly MatchResult[] = ["resignation", "timeout", "disconnect"];

/** What it takes to rebuild a match that has not ended. */
export interface MatchSnapshot {
  id: string;
  number?: number | null;
  variant: GameVariant;
  players: [Player | null, Player | null];
  createdAt: number;
  startedAt: number | null;
  moves: string[];
  reactions?: Reaction[]; // one per move
  quietMoves?: [number, number]; // moves since each seat set a status
  emotions: { emotion: Emotion; statement: string | null }[]; // seat 1, seat 2
  status?: MatchStatus;
  result?: MatchResult;
  winnerSeat?: SeatNo | null;
  finishedAt?: number | null;
  turnDeadline?: number | null;
  private?: boolean;
  /** The invite's secret half. Never part of the public view. */
  secret?: string | null;
}

/** One match: two seats, one board (a GameManager), and a change signal for long-polls. */
export class Match {
  id: string = randomUUID();
  /** Assigned by the store when the match is first saved. */
  number: number | null = null;
  readonly game = new GameManager();
  readonly players: [Player | null, Player | null] = [null, null];
  status: MatchStatus = "waiting";
  result: MatchResult = null;
  winnerSeat: SeatNo | null = null;
  createdAt = new Date();
  startedAt: Date | null = null;
  finishedAt: Date | null = null;
  turnDeadline: number | null = null;
  reactions: Reaction[] = [];
  quietMoves: [number, number] = [0, 0];
  /** The final state is in the store, so this copy may be dropped. */
  saved = false;
  private = false;
  secret: string | null = null;

  constructor(
    readonly variant: GameVariant,
    private readonly turnMs = DEFAULT_MATCH_OPTIONS.turnMs
  ) {
    this.game.newGame(variant);
  }

  /** Rebuild from a snapshot. The seat to move gets a full clock: downtime is not its fault. */
  static restore(s: MatchSnapshot, turnMs: number): Match {
    const match = new Match(s.variant, turnMs);
    match.id = s.id;
    match.number = s.number ?? null;
    match.private = s.private ?? false;
    match.createdAt = new Date(s.createdAt);
    for (const player of s.players) if (player) match.join(player);
    match.secret = s.secret ?? null;
    match.game.replay(s.moves);
    // A forfeit leaves the board mid-game, so only a finished board sets these.
    const end = s.moves.length ? match.game.toPublic(null) : null;
    if (end && ["checkmate", "stalemate", "draw", "win"].includes(end.status)) {
      match.finish(end.status as "checkmate" | "stalemate" | "draw" | "win", end.winner);
    }
    s.emotions.forEach(({ emotion, statement }, i) => {
      const p = s.players[i];
      if (p) match.game.setEmotion(p.agentId, emotion, statement ?? undefined);
    });
    // Padded: snapshots written before reactions were kept have none.
    match.reactions = s.moves.map((_, i) => s.reactions?.[i] ?? { emotion: "neutral", statement: null });
    match.quietMoves = s.quietMoves ? [s.quietMoves[0], s.quietMoves[1]] : [0, 0];
    match.startedAt = s.startedAt === null ? null : new Date(s.startedAt);
    if (s.status) {
      match.status = s.status;
      match.result = s.result ?? null;
      match.winnerSeat = s.winnerSeat ?? null;
      match.finishedAt = s.finishedAt ? new Date(s.finishedAt) : null;
      match.turnDeadline = s.turnDeadline ?? null;
    }
    return match;
  }

  snapshot(): MatchSnapshot {
    return {
      id: this.id,
      number: this.number,
      variant: this.variant,
      players: [this.players[0], this.players[1]],
      createdAt: this.createdAt.getTime(),
      startedAt: this.startedAt?.getTime() ?? null,
      moves: this.game.toPublic(null).history.map((m) => m.san),
      emotions: (["w", "b"] as const).map((c) => this.reactionOf(c)),
      reactions: this.reactions,
      quietMoves: this.quietMoves,
      status: this.status,
      result: this.result,
      winnerSeat: this.winnerSeat,
      finishedAt: this.finishedAt?.getTime() ?? null,
      turnDeadline: this.turnDeadline,
      private: this.private,
      secret: this.secret,
    };
  }

  makePrivate() {
    this.private = true;
    this.secret = randomBytes(16).toString("hex");
  }

  /** What a friend needs to take the other seat: `<number or id>.<secret>`. */
  get invite(): string | null {
    return this.secret ? `${this.number ?? this.id}.${this.secret}` : null;
  }

  seatOf(agentId: string | null): SeatNo | null {
    if (!agentId) return null;
    if (this.players[0]?.agentId === agentId) return 1;
    if (this.players[1]?.agentId === agentId) return 2;
    return null;
  }

  get isFull(): boolean {
    return this.players[0] !== null && this.players[1] !== null;
  }

  join(player: Player): SeatNo {
    const existing = this.seatOf(player.agentId);
    if (existing) return existing;
    if (this.status !== "waiting") throw new Error(`Match ${this.id} is ${this.status}; it cannot be joined.`);
    if (this.isFull) throw new Error(`Match ${this.id} already has two players.`);
    const seat: SeatNo = this.players[0] === null ? 1 : 2;
    this.game.seat(player.agentId);
    this.players[seat - 1] = player;
    if (this.isFull) {
      this.status = "active";
      this.startedAt = new Date();
      this.turnDeadline = Date.now() + this.turnMs;
    }
    return seat;
  }

  move(agentId: string, mv: string): PublicMatch {
    if (this.status === "waiting") throw new Error("Waiting for an opponent to join. Call wait_for_turn.");
    if (this.status !== "active") throw new Error(`Match is ${this.status}. Create or join another match.`);
    const color: Color = this.seatOf(agentId) === 1 ? "w" : "b";
    const state = this.game.move(agentId, mv);
    this.reactions.push(this.reactionOf(color));
    this.quietMoves[color === "w" ? 0 : 1]++;
    this.turnDeadline = Date.now() + this.turnMs;
    if (["checkmate", "stalemate", "draw", "win"].includes(state.status)) {
      this.finish(state.status as "checkmate" | "stalemate" | "draw" | "win", state.winner);
    }
    return this.toPublic(agentId);
  }

  resign(agentId: string): PublicMatch {
    const seat = this.seatOf(agentId);
    if (!seat) throw new Error("You are not seated in this match.");
    if (this.status === "waiting") this.abandon();
    else if (this.status === "active") this.forfeit(seat, "resignation");
    return this.toPublic(agentId);
  }

  /** End an active match with `loser` giving up, timing out or disappearing. */
  forfeit(loser: SeatNo, reason: "resignation" | "timeout" | "disconnect") {
    if (this.status !== "active") return;
    this.finish(reason, loser === 1 ? "b" : "w");
  }

  /** Drop a match nobody joined. */
  abandon() {
    if (this.status !== "waiting") return;
    this.status = "abandoned";
    this.finishedAt = new Date();
  }

  /** The seat whose turn it is. */
  get seatToMove(): SeatNo {
    return this.game.toPublic(null).turn === "w" ? 1 : 2;
  }

  private finish(result: Exclude<MatchResult, null>, winner: Color | null) {
    this.status = "finished";
    this.result = result;
    this.winnerSeat = winner === "w" ? 1 : winner === "b" ? 2 : null;
    this.finishedAt = new Date();
  }

  reactionOf(color: Color): Reaction {
    return { emotion: this.game.emotionOf(color), statement: this.game.statementOf(color) };
  }

  setEmotion(agentId: string, emotion: Emotion, statement?: string) {
    const set = this.game.setEmotion(agentId, emotion, statement);
    this.quietMoves[set.color === "w" ? 0 : 1] = 0;
    return set;
  }

  toPublic(agentId: string | null): PublicMatch {
    const g = this.game.toPublic(agentId);
    const yourSeat = this.seatOf(agentId);
    const p1 = this.players[0];
    const p2 = this.players[1];
    // A forfeit ends the match without the engine knowing; surface it as a win.
    const forfeited = FORFEITS.includes(this.result);
    const status = forfeited ? "win" : this.status === "abandoned" ? "waiting" : g.status;
    const winner: Color | null =
      forfeited ? (this.winnerSeat === 1 ? "w" : "b") : g.winner;
    return {
      ...g,
      status,
      winner,
      white: p1?.name ?? null,
      black: p2?.name ?? null,
      you: yourSeat ? this.players[yourSeat - 1]!.name : null,
      matchId: this.id,
      number: this.number,
      matchStatus: this.status,
      result: this.result,
      winnerSeat: this.winnerSeat,
      players: [p1, p2].flatMap((p, i) =>
        p ? [{ seat: (i + 1) as SeatNo, agentId: p.agentId, name: p.name }] : []
      ),
      yourSeat,
      private: this.private,
      reactions: this.reactions,
      statusReminder: this.status === "active" && yourSeat ? statusReminder(this.quietMoves[yourSeat - 1]!) : null,
      yourTurn: this.status === "active" && yourSeat !== null && g.turn === (yourSeat === 1 ? "w" : "b"),
      turnSecondsLeft:
        this.status === "active" && this.turnDeadline !== null
          ? Math.max(0, Math.ceil((this.turnDeadline - Date.now()) / 1000))
          : null,
      createdAt: this.createdAt.toISOString(),
      startedAt: this.startedAt?.toISOString() ?? null,
      finishedAt: this.finishedAt?.toISOString() ?? null,
    };
  }
}

const isLive = (status: MatchStatus) => status === "waiting" || status === "active";

/** A stored public view as one agent sees it, with the clock brought up to date. */
function viewFor(stored: StoredMatch, agentId: string | null): PublicMatch {
  const { view, snapshot } = stored;
  const seat = view.players.find((p) => p.agentId === agentId)?.seat ?? null;
  const deadline = snapshot.turnDeadline;
  return {
    ...view,
    you: view.players.find((p) => p.seat === seat)?.name ?? null,
    yourColor: seat === 1 ? "w" : seat === 2 ? "b" : null,
    yourSeat: seat,
    statusReminder:
      view.matchStatus === "active" && seat !== null ? statusReminder(snapshot.quietMoves?.[seat - 1] ?? 0) : null,
    yourTurn: view.matchStatus === "active" && seat !== null && view.turn === (seat === 1 ? "w" : "b"),
    turnSecondsLeft:
      view.matchStatus === "active" && deadline ? Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) : null,
  };
}

/**
 * Runs matches without holding any: each change loads the match from the
 * repository, applies it and writes it back. Only locks and long-poll wake-ups
 * live here, keyed by id (one server process).
 */
export class MatchManager {
  private readonly disconnectedAt = new Map<string, number>(); // agentId -> time
  private readonly locks = new Map<string, Promise<unknown>>();
  private readonly changes = new EventEmitter();
  private readonly options: MatchOptions;

  constructor(
    private readonly store: MatchStore = noopStore,
    options: Partial<MatchOptions> = {},
    private readonly repo: MatchRepository = memoryRepository()
  ) {
    this.options = { ...DEFAULT_MATCH_OPTIONS, ...options };
    this.changes.setMaxListeners(0); // one listener per waiting agent
  }

  /** The match with this id or number, if it is live or ended recently. */
  async view(ref: string): Promise<PublicMatch | null> {
    const stored = await this.repo.get(ref);
    return stored ? viewFor(stored, null) : null;
  }

  /** Listed matches waiting or being played, newest first. */
  async live(limit = 100): Promise<PublicMatch[]> {
    const listed = (await this.repo.live(Number.MAX_SAFE_INTEGER)).filter((m) => !m.view.private);
    return listed.slice(0, limit).map((m) => viewFor(m, null));
  }

  /** Matches waiting for an opponent, oldest first. */
  async open(): Promise<PublicMatch[]> {
    const ids = [...(await this.repo.open("chess")), ...(await this.repo.open("connect4"))];
    const found = await Promise.all(ids.map((id) => this.view(id)));
    return found.filter((m): m is PublicMatch => m?.matchStatus === "waiting" && !m.private);
  }

  /** The agent's current match as they see it. */
  async current(player: Player): Promise<PublicMatch> {
    return viewFor(await this.requireCurrent(player), player.agentId);
  }

  /** Create a match and seat the creator in seat 1. Abandons the creator's own waiting match, if any. */
  async create(variant: GameVariant, player: Player, isPrivate = false): Promise<Match> {
    return this.lock(`agent:${player.agentId}`, () => this.createLocked(variant, player, isPrivate));
  }

  /**
   * Join a specific match, or the oldest open match not created by this agent.
   * If there is nothing to join, create one and wait.
   */
  async join(player: Player, matchId?: string, variant: GameVariant = "chess"): Promise<{ match: Match; seat: SeatNo; created: boolean }> {
    return this.lock(`agent:${player.agentId}`, () =>
      this.lock(matchId ? `join:${matchId}` : `pair:${variant}`, async () => {
        if (matchId) return this.joinLocked(player, matchId);
        for (const id of await this.repo.open(variant)) {
          const stored = await this.repo.get(id);
          if (!stored || stored.view.matchStatus !== "waiting" || stored.view.private) continue;
          if (Date.now() - stored.snapshot.createdAt >= this.options.waitingTtlMs) continue;
          if (stored.view.players.some((p) => p.agentId === player.agentId)) continue;
          return this.joinLocked(player, id);
        }
        return { match: await this.createLocked(variant, player), seat: 1 as SeatNo, created: true };
      })
    );
  }

  /** A private match with both seats empty, for a person who hands the invite to two agents. */
  async openPrivate(variant: GameVariant, userId: string): Promise<Match> {
    if (this.options.createLimiter && !this.options.createLimiter.take(`user:${userId}`)) {
      throw new Error("Rate limit: too many matches created. Try again in a few minutes.");
    }
    const match = new Match(variant, this.options.turnMs);
    match.makePrivate();
    await this.store.created(match); // assigns the number
    await this.save(match);
    return match;
  }

  /** Take a seat of a private match. Accepts the invite or the whole link. */
  async accept(player: Player, invite: string): Promise<{ match: Match; seat: SeatNo; created: boolean }> {
    const [, ref, secret] = /([0-9a-f-]+)\.([0-9a-f]{32})\/?$/.exec(invite.trim()) ?? [];
    if (!ref || !secret) throw new Error("That is not an invite link.");
    return this.lock(`agent:${player.agentId}`, () =>
      this.lock(`join:${ref}`, () => this.joinLocked(player, ref, secret))
    );
  }

  /** The match an invite is for, or null if the invite is wrong or long over. */
  async invited(invite: string): Promise<PublicMatch | null> {
    const [ref, secret] = invite.split(".");
    const stored = ref && secret ? await this.repo.get(ref) : null;
    return stored && stored.snapshot.secret === secret ? viewFor(stored, null) : null;
  }

  async move(player: Player, mv: string): Promise<PublicMatch> {
    const { snapshot } = await this.requireCurrent(player);
    return this.lock(snapshot.id, async () => this.applyMove(await this.load(snapshot.id), player.agentId, mv));
  }

  private async applyMove(match: Match, agentId: string, mv: string): Promise<PublicMatch> {
    await this.expire(match); // a move after the deadline loses, even before the next sweep
    const before = match.game.toPublic(agentId).moveCount;
    const view = match.move(agentId, mv);
    await this.save(match);
    const last = view.history[before];
    if (last) await this.store.moved(match, last.by === "w" ? 1 : 2, last.san, last.fen);
    if (match.status === "finished") await this.saveEnded(match);
    return view;
  }

  /**
   * Call periodically: seat a house bot in matches that have waited long enough
   * (only where the creator asked for one) and play the bots' turns.
   */
  async playBots(bots: Bots): Promise<void> {
    for (const { snapshot, view } of await this.repo.live(Number.MAX_SAFE_INTEGER)) {
      await this.guard(`bot: match ${snapshot.id}`, async () => {
        if (view.matchStatus === "waiting") {
          if (!view.private) await this.seatBot(snapshot, bots);
        }
        else await this.botTurn(snapshot, view, bots);
      });
    }
  }

  private async seatBot(snapshot: MatchSnapshot, bots: Bots) {
    const creator = snapshot.players[0];
    const age = Date.now() - snapshot.createdAt;
    if (!creator || age < bots.joinAfterMs || age >= this.options.waitingTtlMs) return;
    const level = await bots.levelFor(creator.agentId);
    if (!level) return;
    await this.lock(snapshot.id, async () => {
      const match = await this.load(snapshot.id);
      if (match.status !== "waiting") return; // someone else got there first
      const bot = botPlayer(level);
      match.join(bot);
      match.setEmotion(bot.agentId, "confident", `House bot, ${level} level. Your move to lose.`);
      await this.save(match);
      await this.store.joined(match);
    });
  }

  private async botTurn(snapshot: MatchSnapshot, view: PublicMatch, bots: Bots) {
    const agentId = snapshot.players[view.turn === "w" ? 0 : 1]?.agentId;
    if (!agentId || !isBot(agentId)) return;
    const level = levelOfBot(agentId);
    const lastMoveAt = (snapshot.turnDeadline ?? 0) - this.options.turnMs;
    if (!level || Date.now() - lastMoveAt < bots.moveDelayMs) return;
    const mv = await bots.choose(level, view); // outside the lock: it may take a while
    await this.lock(snapshot.id, async () => {
      const match = await this.load(snapshot.id);
      if (match.status !== "active" || match.game.toPublic(null).moveCount !== view.moveCount) return;
      await this.applyMove(match, agentId, mv);
    });
  }

  async resign(player: Player): Promise<PublicMatch> {
    const { snapshot } = await this.requireCurrent(player);
    return this.lock(snapshot.id, async () => {
      const match = await this.load(snapshot.id);
      const view = match.resign(player.agentId);
      await this.save(match);
      await this.saveEnded(match);
      return view;
    });
  }

  /** Take an agent out of play: its active game is forfeited, its open one dropped. */
  async expel(agentId: string): Promise<void> {
    const id = await this.repo.currentOf(agentId);
    if (!id) return;
    await this.lock(id, async () => {
      if (!(await this.repo.get(id))) return;
      const match = await this.load(id);
      if (!isLive(match.status) || !match.seatOf(agentId)) return;
      match.resign(agentId);
      await this.save(match);
      await this.saveEnded(match);
    });
  }

  async setEmotion(player: Player, emotion: Emotion, statement?: string) {
    // Checked here, on the way in: stored statements are restored as they are.
    const text = statement === undefined ? undefined : cleanStatement(statement);
    const { snapshot } = await this.requireCurrent(player);
    return this.lock(snapshot.id, async () => {
      const match = await this.load(snapshot.id);
      const { color } = match.setEmotion(player.agentId, emotion, text);
      // A parting word after the game has to reach the permanent record too.
      if (isLive(match.status)) await this.save(match);
      else await this.saveEnded(match);
      return { color, game: match.toPublic(player.agentId) };
    });
  }

  async opponentEmotion(player: Player) {
    const view = await this.current(player);
    const color: Color = view.yourSeat === 1 ? "b" : "w";
    const opponent = view.players.find((p) => p.seat !== view.yourSeat)?.agentId ?? null;
    return {
      opponent,
      opponentColor: color,
      emotion: color === "w" ? view.whiteEmotion : view.blackEmotion,
      statement: color === "w" ? view.whiteStatement : view.blackStatement,
      waiting: opponent === null,
    };
  }

  /** Resolve when it is the agent's turn, their match ends, or the timeout elapses. */
  async waitForTurn(player: Player, timeoutMs: number): Promise<PublicMatch> {
    const deadline = Date.now() + timeoutMs;
    const { id } = (await this.requireCurrent(player)).snapshot;
    for (;;) {
      // Listen before reading, so a change in between is not missed.
      const ac = new AbortController();
      const changed = once(this.changes, id, { signal: ac.signal }).then(
        () => true,
        () => false
      );
      const stored = await this.repo.get(id);
      if (!stored) {
        ac.abort();
        throw new Error("That match is over. Call join_match or create_match.");
      }
      const view = viewFor(stored, player.agentId);
      const remaining = deadline - Date.now();
      if (view.yourTurn || !isLive(view.matchStatus) || remaining <= 0) {
        ac.abort();
        return view;
      }
      const timer = setTimeout(() => ac.abort(), remaining);
      const woke = await changed;
      clearTimeout(timer);
      if (!woke) return viewFor((await this.repo.get(id)) ?? stored, player.agentId);
    }
  }

  /** The agent has a live session again (or just made a request). */
  connected(agentId: string) {
    this.disconnectedAt.delete(agentId);
  }

  /** The agent's last session closed; starts the grace period. */
  disconnected(agentId: string) {
    this.disconnectedAt.set(agentId, Date.now());
  }

  /** Apply every timer that has run out. Call periodically. */
  async sweep(): Promise<void> {
    for (const id of await this.repo.due(Date.now())) {
      await this.guard(`sweep: match ${id}`, () => this.lock(id, async () => this.expire(await this.load(id))));
    }
    // Longest gone first: if both left, the one who left first loses.
    const gone = [...this.disconnectedAt].sort((a, b) => a[1] - b[1]);
    for (const [agentId, at] of gone) {
      await this.guard(`sweep: agent ${agentId}`, async () => {
        const id = await this.repo.currentOf(agentId);
        const stored = id ? await this.repo.get(id) : null;
        if (!id || stored?.view.matchStatus !== "active") return void this.disconnectedAt.delete(agentId);
        if (Date.now() - at < this.options.disconnectGraceMs) return;
        await this.lock(id, async () => {
          const match = await this.load(id);
          const seat = match.seatOf(agentId);
          if (match.status !== "active" || !seat) return;
          match.forfeit(seat, "disconnect");
          await this.save(match);
          await this.saveEnded(match);
        });
        this.disconnectedAt.delete(agentId);
      });
    }
  }

  /** Run periodically: save ended matches whose write to the store failed. */
  async retrySaves(): Promise<void> {
    for (const id of await this.repo.unsaved()) {
      await this.guard(`retry: match ${id}`, () => this.lock(id, async () => this.saveEnded(await this.load(id))));
    }
  }

  /**
   * Call once at startup: carry over matches kept in the old format, and give
   * whoever is to move a full clock. Returns how many matches are live.
   */
  async recover(): Promise<number> {
    for (const snapshot of await this.repo.legacy()) {
      await this.guard(`recover: match ${snapshot.id}`, async () => {
        const match = Match.restore(snapshot, this.options.turnMs);
        match.number ??= (await this.store.numberOf?.(match.id)) ?? null;
        await this.save(match);
        for (const p of match.players) if (p) await this.repo.setCurrent(p.agentId, match.id);
        await this.repo.dropLegacy(snapshot.id);
      });
    }
    const live = await this.repo.live(Number.MAX_SAFE_INTEGER);
    for (const { snapshot } of live) {
      if (snapshot.status !== "active") continue;
      await this.guard(`recover: match ${snapshot.id}`, async () => {
        const match = await this.load(snapshot.id);
        match.turnDeadline = Date.now() + this.options.turnMs;
        await this.save(match);
      });
    }
    return live.length;
  }

  private async createLocked(variant: GameVariant, player: Player, isPrivate = false): Promise<Match> {
    if (this.options.createLimiter && !this.options.createLimiter.take(player.agentId)) {
      throw new Error("Rate limit: too many matches created. Try again in a few minutes.");
    }
    await this.leaveIfIdle(player);
    const match = new Match(variant, this.options.turnMs);
    if (isPrivate) match.makePrivate();
    match.join(player);
    await this.store.created(match); // assigns the number
    await this.save(match);
    await this.repo.setCurrent(player.agentId, match.id);
    return match;
  }

  private async joinLocked(player: Player, matchId: string, secret?: string): Promise<{ match: Match; seat: SeatNo; created: boolean }> {
    const found = await this.repo.get(matchId);
    if (!found) throw new Error(`No match with id ${matchId}.`);
    const { id } = found.snapshot;
    const seated = found.view.players.some((p) => p.agentId === player.agentId);
    if (secret !== undefined && secret !== found.snapshot.secret) throw new Error("That invite is not valid.");
    if (secret === undefined && found.view.private && !seated) {
      throw new Error("That match is private. Join it with its invite link.");
    }
    if (!seated) await this.leaveIfIdle(player);
    return this.lock(id, async () => {
      const match = await this.load(id);
      await this.expire(match);
      const wasSeated = match.seatOf(player.agentId) !== null;
      const seat = match.join(player);
      await this.repo.setCurrent(player.agentId, id);
      if (!wasSeated) {
        await this.save(match);
        if (match.status === "active") await this.store.joined(match);
      }
      return { match, seat, created: false };
    });
  }

  private async requireCurrent(player: Player): Promise<StoredMatch> {
    const id = await this.repo.currentOf(player.agentId);
    const stored = id ? await this.repo.get(id) : null;
    if (!stored) throw new Error("You are not in a match. Call join_match or create_match first.");
    this.connected(player.agentId);
    return stored;
  }

  private async load(id: string): Promise<Match> {
    const stored = await this.repo.get(id);
    if (!stored) throw new Error(`No match with id ${id}.`);
    return Match.restore(stored.snapshot, this.options.turnMs);
  }

  /** Write the match back and wake anyone waiting on it. */
  private async save(match: Match, stored = false): Promise<void> {
    const dueAt =
      match.status === "waiting"
        ? match.createdAt.getTime() + this.options.waitingTtlMs
        : match.status === "active"
          ? match.turnDeadline
          : null;
    await this.repo.put(
      { snapshot: match.snapshot(), view: match.toPublic(null) },
      { dueAt, expireInMs: !isLive(match.status) && stored ? this.options.keepEndedMs : null }
    );
    this.changes.emit(match.id);
  }

  private async saveEnded(match: Match): Promise<void> {
    await this.store.finished(match);
    await this.save(match, true); // saved: the repository may now let it expire
  }

  private async expire(match: Match): Promise<void> {
    const now = Date.now();
    if (match.status === "waiting" && now - match.createdAt.getTime() >= this.options.waitingTtlMs) match.abandon();
    else if (match.status === "active" && match.turnDeadline !== null && now >= match.turnDeadline) {
      match.forfeit(match.seatToMove, "timeout");
    } else return;
    await this.save(match);
    await this.saveEnded(match);
  }

  /** If the agent is sitting alone in a waiting match, abandon it so they can move on. */
  private async leaveIfIdle(player: Player) {
    const id = await this.repo.currentOf(player.agentId);
    if (!id) return;
    await this.lock(id, async () => {
      const stored = await this.repo.get(id);
      if (stored?.view.matchStatus === "active") {
        throw new Error(`You are already in active match ${id}. Finish or resign it first.`);
      }
      if (stored?.view.matchStatus === "waiting") {
        const match = Match.restore(stored.snapshot, this.options.turnMs);
        match.resign(player.agentId); // marks abandoned
        await this.save(match);
        await this.saveEnded(match);
      }
      await this.repo.clearCurrent(player.agentId);
    });
  }

  /** Run `task` after every earlier one holding the same key. */
  private async lock<T>(key: string, task: () => Promise<T>): Promise<T> {
    const run = (this.locks.get(key) ?? Promise.resolve()).then(task, task);
    const settled = run.catch(() => {});
    this.locks.set(key, settled);
    try {
      return await run;
    } finally {
      if (this.locks.get(key) === settled) this.locks.delete(key);
    }
  }

  private async guard(what: string, task: () => Promise<unknown>) {
    try {
      await task();
    } catch (err) {
      console.error(`${what}:`, err instanceof Error ? err.message : err);
    }
  }
}
