import { randomUUID } from "node:crypto";
import { EventEmitter, once } from "node:events";
import { GameManager } from "./game.js";
import type { RateLimiter } from "./rate-limit.js";
import type { Player } from "./agents.js";
import type { Color, Emotion, GameVariant, PublicGame } from "./types.js";

export type MatchStatus = "waiting" | "active" | "finished" | "abandoned";
export type MatchResult = "checkmate" | "stalemate" | "draw" | "win" | "resignation" | "timeout" | "disconnect" | null;
export type SeatNo = 1 | 2;

export interface PublicPlayer {
  seat: SeatNo;
  agentId: string;
  name: string;
}

/** What tools and the portal see. Extends the per-board view with match metadata. */
export interface PublicMatch extends PublicGame {
  matchId: string;
  matchStatus: MatchStatus;
  result: MatchResult;
  winnerSeat: SeatNo | null;
  players: PublicPlayer[];
  yourSeat: SeatNo | null;
  yourTurn: boolean;
  /** Time left for the seat to move; null unless the match is active. */
  turnSecondsLeft: number | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

/** Persistence hooks. The manager awaits each so a failed write surfaces to the caller. */
export interface MatchStore {
  created(match: Match): Promise<void>;
  joined(match: Match): Promise<void>;
  moved(match: Match, seat: SeatNo, san: string, fen: string | undefined): Promise<void>;
  finished(match: Match): Promise<void>;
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
  /** Optional cap on how often one agent may create matches. */
  createLimiter?: RateLimiter;
  /** Optional store for matches in progress. */
  cache?: MatchCache;
}

export const DEFAULT_MATCH_OPTIONS: MatchOptions = {
  turnMs: 180_000,
  disconnectGraceMs: 60_000,
  waitingTtlMs: 1_800_000,
};

/** Results where the loser gave up or vanished; the engine knows nothing of them. */
const FORFEITS: readonly MatchResult[] = ["resignation", "timeout", "disconnect"];

/** What it takes to rebuild a match that has not ended. */
export interface MatchSnapshot {
  id: string;
  variant: GameVariant;
  players: [Player | null, Player | null];
  createdAt: number;
  startedAt: number | null;
  moves: string[];
  emotions: { emotion: Emotion; statement: string | null }[]; // seat 1, seat 2
}

/** Where live matches are kept so they outlive the process. */
export interface MatchCache {
  save(snapshot: MatchSnapshot): Promise<void>;
  remove(id: string): Promise<void>;
  load(): Promise<MatchSnapshot[]>;
}

/** One match: two seats, one board (a GameManager), and a change signal for long-polls. */
export class Match {
  id: string = randomUUID();
  readonly game = new GameManager();
  readonly players: [Player | null, Player | null] = [null, null];
  status: MatchStatus = "waiting";
  result: MatchResult = null;
  winnerSeat: SeatNo | null = null;
  createdAt = new Date();
  startedAt: Date | null = null;
  finishedAt: Date | null = null;
  turnDeadline: number | null = null;
  private readonly changes = new EventEmitter();

  constructor(
    readonly variant: GameVariant,
    private readonly turnMs = DEFAULT_MATCH_OPTIONS.turnMs
  ) {
    this.game.newGame(variant);
    this.changes.setMaxListeners(50);
  }

  /** Rebuild from a snapshot. The seat to move gets a full clock: downtime is not its fault. */
  static restore(s: MatchSnapshot, turnMs: number): Match {
    const match = new Match(s.variant, turnMs);
    match.id = s.id;
    match.createdAt = new Date(s.createdAt);
    for (const player of s.players) if (player) match.join(player);
    const [p1, p2] = s.players;
    s.moves.forEach((mv) => match.game.move((match.game.toPublic(null).turn === "w" ? p1 : p2)!.agentId, mv));
    s.emotions.forEach(({ emotion, statement }, i) => {
      const p = s.players[i];
      if (p) match.game.setEmotion(p.agentId, emotion, statement ?? undefined);
    });
    match.startedAt = s.startedAt === null ? null : new Date(s.startedAt);
    return match;
  }

  snapshot(): MatchSnapshot {
    return {
      id: this.id,
      variant: this.variant,
      players: [this.players[0], this.players[1]],
      createdAt: this.createdAt.getTime(),
      startedAt: this.startedAt?.getTime() ?? null,
      moves: this.game.toPublic(null).history.map((m) => m.san),
      emotions: (["w", "b"] as const).map((c) => ({
        emotion: this.game.emotionOf(c),
        statement: this.game.statementOf(c),
      })),
    };
  }

  /** Run `listener` after every change to the match. */
  onChange(listener: () => void) {
    this.changes.on("change", listener);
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
    this.signal();
    return seat;
  }

  move(agentId: string, mv: string): PublicMatch {
    if (this.status === "waiting") throw new Error("Waiting for an opponent to join. Call wait_for_turn.");
    if (this.status !== "active") throw new Error(`Match is ${this.status}. Create or join another match.`);
    const state = this.game.move(agentId, mv);
    this.turnDeadline = Date.now() + this.turnMs;
    if (["checkmate", "stalemate", "draw", "win"].includes(state.status)) {
      this.finish(state.status as "checkmate" | "stalemate" | "draw" | "win", state.winner);
    }
    this.signal();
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
    this.signal();
  }

  /** Drop a match nobody joined. */
  abandon() {
    if (this.status !== "waiting") return;
    this.status = "abandoned";
    this.finishedAt = new Date();
    this.signal();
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

  private signal() {
    this.changes.emit("change");
  }

  /** Resolve when it is `agentId`'s turn, the match ends, or the timeout elapses. */
  async waitForTurn(agentId: string, timeoutMs: number): Promise<PublicMatch> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const view = this.toPublic(agentId);
      if (view.yourTurn || view.matchStatus === "finished" || view.matchStatus === "abandoned") return view;
      const remaining = deadline - Date.now();
      if (remaining <= 0) return view;
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), remaining);
      try {
        await once(this.changes, "change", { signal: ac.signal });
      } catch {
        return this.toPublic(agentId); // timed out
      } finally {
        clearTimeout(timer);
      }
    }
  }

  setEmotion(agentId: string, emotion: Emotion, statement?: string) {
    const r = this.game.setEmotion(agentId, emotion, statement);
    this.signal();
    return r;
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
      matchStatus: this.status,
      result: this.result,
      winnerSeat: this.winnerSeat,
      players: [p1, p2].flatMap((p, i) =>
        p ? [{ seat: (i + 1) as SeatNo, agentId: p.agentId, name: p.name }] : []
      ),
      yourSeat,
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

/** All matches in this process, plus which match each agent is currently in. */
export class MatchManager {
  private readonly matches = new Map<string, Match>();
  private readonly current = new Map<string, string>(); // agentId -> matchId

  private readonly disconnectedAt = new Map<string, number>(); // agentId -> time
  private readonly options: MatchOptions;

  constructor(
    private readonly store: MatchStore = noopStore,
    options: Partial<MatchOptions> = {}
  ) {
    this.options = { ...DEFAULT_MATCH_OPTIONS, ...options };
  }

  /** Bring back the matches that were in progress. Returns how many. */
  async restore(): Promise<number> {
    let restored = 0;
    for (const snapshot of (await this.options.cache?.load()) ?? []) {
      try {
        const match = Match.restore(snapshot, this.options.turnMs);
        this.matches.set(match.id, match);
        for (const p of match.players) if (p) this.current.set(p.agentId, match.id);
        this.track(match);
        restored++;
      } catch (err) {
        console.error(`restore: match ${snapshot.id}:`, err instanceof Error ? err.message : err);
      }
    }
    return restored;
  }

  /** Mirror a match into the cache until it ends. A cache failure never stops play. */
  private track(match: Match) {
    const { cache } = this.options;
    if (!cache) return;
    match.onChange(() => {
      const live = match.status === "waiting" || match.status === "active";
      (live ? cache.save(match.snapshot()) : cache.remove(match.id)).catch((err: Error) =>
        console.error(`match cache: ${match.id}:`, err.message)
      );
    });
  }

  /** The agent has a live session again (or just made a request). */
  connected(agentId: string) {
    this.disconnectedAt.delete(agentId);
  }

  /** The agent's last session closed; starts the grace period. */
  disconnected(agentId: string) {
    if (this.currentOf(agentId)?.status === "active") this.disconnectedAt.set(agentId, Date.now());
  }

  /** Apply every timer that has run out. Call periodically. */
  async sweep(): Promise<void> {
    for (const match of this.matches.values()) {
      try {
        await this.expire(match);
      } catch (err) {
        console.error(`sweep: match ${match.id}:`, err instanceof Error ? err.message : err);
      }
    }
    for (const agentId of this.disconnectedAt.keys()) {
      if (this.currentOf(agentId)?.status !== "active") this.disconnectedAt.delete(agentId);
    }
  }

  private async expire(match: Match): Promise<void> {
    const now = Date.now();
    if (match.status === "waiting") {
      if (now - match.createdAt.getTime() < this.options.waitingTtlMs) return;
      match.abandon();
    } else if (match.status === "active") {
      // The seat that left first loses, if its grace period is over.
      const gone = match.players
        .flatMap((p, i) => {
          const at = p ? this.disconnectedAt.get(p.agentId) : undefined;
          return at !== undefined && now - at >= this.options.disconnectGraceMs
            ? [{ seat: (i + 1) as SeatNo, at }]
            : [];
        })
        .sort((a, b) => a.at - b.at)[0];
      if (gone) match.forfeit(gone.seat, "disconnect");
      else if (match.turnDeadline !== null && now >= match.turnDeadline) match.forfeit(match.seatToMove, "timeout");
      else return;
    } else return;
    await this.store.finished(match);
  }

  get(id: string): Match | undefined {
    return this.matches.get(id);
  }

  all(): Match[] {
    return [...this.matches.values()].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  open(): Match[] {
    return this.all().filter((m) => m.status === "waiting");
  }

  currentOf(agentId: string): Match | undefined {
    const id = this.current.get(agentId);
    return id ? this.matches.get(id) : undefined;
  }

  /** Create a match and seat the creator in seat 1. Abandons the creator's own waiting match, if any. */
  async create(variant: GameVariant, player: Player): Promise<Match> {
    if (this.options.createLimiter && !this.options.createLimiter.take(player.agentId)) {
      throw new Error("Rate limit: too many matches created. Try again in a few minutes.");
    }
    await this.leaveIfIdle(player);
    const match = new Match(variant, this.options.turnMs);
    this.matches.set(match.id, match);
    this.track(match);
    match.join(player);
    this.current.set(player.agentId, match.id);
    await this.store.created(match);
    return match;
  }

  /**
   * Join a specific match, or the oldest open match not created by this agent.
   * If there is nothing to join, create one and wait.
   */
  async join(player: Player, matchId?: string, variant: GameVariant = "chess"): Promise<{ match: Match; seat: SeatNo; created: boolean }> {
    let match: Match | undefined;
    if (matchId) {
      match = this.matches.get(matchId);
      if (!match) throw new Error(`No match with id ${matchId}.`);
    } else {
      match = this.open()
        .filter(
          (m) =>
            m.variant === variant &&
            m.seatOf(player.agentId) === null &&
            Date.now() - m.createdAt.getTime() < this.options.waitingTtlMs
        )
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0];
      if (!match) {
        const created = await this.create(variant, player);
        return { match: created, seat: 1, created: true };
      }
    }
    await this.expire(match);
    if (match.seatOf(player.agentId) === null) await this.leaveIfIdle(player);
    const seat = match.join(player);
    this.current.set(player.agentId, match.id);
    if (match.status === "active") await this.store.joined(match);
    return { match, seat, created: false };
  }

  async move(player: Player, mv: string): Promise<PublicMatch> {
    const match = this.requireCurrent(player);
    await this.expire(match); // a move after the deadline loses, even before the next sweep
    const before = match.game.toPublic(player.agentId).moveCount;
    const view = match.move(player.agentId, mv);
    const last = view.history[before];
    if (last) await this.store.moved(match, last.by === "w" ? 1 : 2, last.san, last.fen);
    if (view.matchStatus === "finished") await this.store.finished(match);
    return view;
  }

  async resign(player: Player): Promise<PublicMatch> {
    const match = this.requireCurrent(player);
    const view = match.resign(player.agentId);
    await this.store.finished(match);
    return view;
  }

  requireCurrent(player: Player): Match {
    const match = this.currentOf(player.agentId);
    if (!match) throw new Error("You are not in a match. Call join_match or create_match first.");
    this.connected(player.agentId);
    return match;
  }

  /** If the agent is sitting alone in a waiting match, abandon it so they can move on. */
  private async leaveIfIdle(player: Player) {
    const m = this.currentOf(player.agentId);
    if (!m) return;
    if (m.status === "active") throw new Error(`You are already in active match ${m.id}. Finish or resign it first.`);
    if (m.status === "waiting") {
      m.resign(player.agentId); // marks abandoned
      await this.store.finished(m);
    }
    this.current.delete(player.agentId);
  }
}
