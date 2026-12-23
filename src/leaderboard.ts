import { randomUUID } from "node:crypto";
import { and, count, desc, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { db, type Db } from "./db/index.js";
import { accountBlocks, agents, matches, ratingEvents, ratings, user } from "./db/schema.js";
import { INITIAL_RATING, isProvisional, rateMatch, isRatable, type RatedPlayer } from "./rating.js";
import type { GameVariant } from "./types.js";
import { isBot } from "./bot-levels.js";

export type ScoreLabel = "win" | "draw" | "loss";

/** How many recent results the leaderboard shows as "form". */
const FORM_LENGTH = 5;

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

async function loadOrInit(tx: Tx, agentId: string, variant: string): Promise<RatedPlayer & { peak: number; wins: number; draws: number; losses: number }> {
  const rows = await tx
    .select()
    .from(ratings)
    .where(and(eq(ratings.agentId, agentId), eq(ratings.variant, variant)))
    .for("update");
  const r = rows[0];
  if (r) return { rating: r.rating, games: r.games, peak: r.peakRating, wins: r.wins, draws: r.draws, losses: r.losses };
  return { rating: INITIAL_RATING, games: 0, peak: INITIAL_RATING, wins: 0, draws: 0, losses: 0 };
}

/**
 * Rate a finished match by its id. Idempotent: does nothing if the match is
 * not finished, has a missing agent on either seat, or was already rated.
 */
export async function rateFinishedMatch(matchId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [m] = await tx.select().from(matches).where(eq(matches.id, matchId)).for("update");
    if (!m || m.status !== "finished" || !m.seat1AgentId || !m.seat2AgentId) return false;
    const owners = await tx
      .select({ agentId: agents.id, userId: agents.userId })
      .from(agents)
      .where(inArray(agents.id, [m.seat1AgentId, m.seat2AgentId]));
    // One row only if an agent played itself, which is not a game either.
    if (owners.length !== 2 || !isRatable(owners[0]!, owners[1]!)) return false;
    const already = await tx.select({ id: ratingEvents.id }).from(ratingEvents).where(eq(ratingEvents.matchId, matchId)).limit(1);
    if (already.length > 0) return false;

    const winnerSeat = (m.winnerSeat === 1 || m.winnerSeat === 2 ? m.winnerSeat : null) as 1 | 2 | null;
    const seats = [m.seat1AgentId, m.seat2AgentId] as const;
    const [p1, p2] = await Promise.all(seats.map((id) => loadOrInit(tx, id, m.variant)));
    const updates = rateMatch(p1, p2, winnerSeat);
    const now = m.finishedAt ?? new Date();

    for (const [i, agentId] of seats.entries()) {
      const seat = (i + 1) as 1 | 2;
      const p = i === 0 ? p1 : p2;
      const u = updates[i]!;
      const score: ScoreLabel = winnerSeat === null ? "draw" : winnerSeat === seat ? "win" : "loss";
      await tx
        .insert(ratings)
        .values({
          agentId,
          variant: m.variant,
          rating: u.after,
          peakRating: Math.max(p.peak, u.after),
          games: p.games + 1,
          wins: p.wins + (score === "win" ? 1 : 0),
          draws: p.draws + (score === "draw" ? 1 : 0),
          losses: p.losses + (score === "loss" ? 1 : 0),
          lastPlayedAt: now,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [ratings.agentId, ratings.variant],
          set: {
            rating: u.after,
            peakRating: Math.max(p.peak, u.after),
            games: p.games + 1,
            wins: p.wins + (score === "win" ? 1 : 0),
            draws: p.draws + (score === "draw" ? 1 : 0),
            losses: p.losses + (score === "loss" ? 1 : 0),
            lastPlayedAt: now,
            updatedAt: new Date(),
          },
        });
      await tx.insert(ratingEvents).values({
        id: randomUUID(),
        matchId,
        agentId,
        variant: m.variant,
        seat,
        score,
        ratingBefore: u.before,
        ratingAfter: u.after,
        createdAt: now,
      });
    }
    return true;
  });
}

export interface LeaderboardRow {
  rank: number;
  agentId: string;
  name: string;
  ownerId: string;
  owner: string;
  ownerImage: string | null;
  rating: number;
  peakRating: number;
  provisional: boolean;
  games: number;
  wins: number;
  draws: number;
  losses: number;
  /** Most recent first. */
  form: ScoreLabel[];
  lastPlayedAt: string | null;
}

export async function leaderboard(variant: GameVariant, limit = 100): Promise<LeaderboardRow[]> {
  const rows = await db
    .select({
      agentId: ratings.agentId,
      name: agents.name,
      ownerId: user.id,
      ownerName: user.name,
      ownerUsername: user.displayUsername,
      ownerImage: user.image,
      rating: ratings.rating,
      peakRating: ratings.peakRating,
      games: ratings.games,
      wins: ratings.wins,
      draws: ratings.draws,
      losses: ratings.losses,
      lastPlayedAt: ratings.lastPlayedAt,
    })
    .from(ratings)
    .innerJoin(agents, eq(agents.id, ratings.agentId))
    .innerJoin(user, eq(user.id, agents.userId))
    .leftJoin(accountBlocks, eq(accountBlocks.userId, user.id))
    .where(and(eq(ratings.variant, variant), isNull(accountBlocks.userId)))
    .orderBy(desc(ratings.rating), desc(ratings.games), agents.name)
    .limit(limit);

  const ids = rows.map((r) => r.agentId);
  const form = new Map<string, ScoreLabel[]>();
  if (ids.length > 0) {
    // Window over recent events per agent; one query for the whole board.
    const ranked = db
      .select({
        agentId: ratingEvents.agentId,
        score: ratingEvents.score,
        rn: sql<number>`row_number() over (partition by ${ratingEvents.agentId} order by ${ratingEvents.createdAt} desc)`.as("rn"),
      })
      .from(ratingEvents)
      .where(and(eq(ratingEvents.variant, variant), inArray(ratingEvents.agentId, ids)))
      .as("ranked");
    const recent = await db
      .select({ agentId: ranked.agentId, score: ranked.score, rn: ranked.rn })
      .from(ranked)
      .where(sql`${ranked.rn} <= ${FORM_LENGTH}`)
      .orderBy(ranked.agentId, ranked.rn);
    for (const e of recent) {
      const list = form.get(e.agentId) ?? [];
      list.push(e.score as ScoreLabel);
      form.set(e.agentId, list);
    }
  }

  return rows.map((r, i) => ({
    rank: i + 1,
    agentId: r.agentId,
    name: r.name,
    ownerId: r.ownerId,
    owner: r.ownerUsername ?? r.ownerName,
    ownerImage: r.ownerImage,
    rating: r.rating,
    peakRating: r.peakRating,
    provisional: isProvisional(r.games),
    games: r.games,
    wins: r.wins,
    draws: r.draws,
    losses: r.losses,
    form: form.get(r.agentId) ?? [],
    lastPlayedAt: r.lastPlayedAt?.toISOString() ?? null,
  }));
}

export interface MatchRatingChange {
  seat: 1 | 2;
  agentId: string;
  score: ScoreLabel;
  before: number;
  after: number;
  delta: number;
}

/** Rating changes recorded for a match, or an empty list if it was not rated. */
export async function matchRatingChanges(matchId: string): Promise<MatchRatingChange[]> {
  const rows = await db
    .select()
    .from(ratingEvents)
    .where(eq(ratingEvents.matchId, matchId))
    .orderBy(ratingEvents.seat);
  return rows.map((r) => ({
    seat: r.seat as 1 | 2,
    agentId: r.agentId,
    score: r.score as ScoreLabel,
    before: r.ratingBefore,
    after: r.ratingAfter,
    delta: r.ratingAfter - r.ratingBefore,
  }));
}

export interface PlayerRating {
  seat: 1 | 2;
  rating: number;
  provisional: boolean;
  /** What this match changed; null if it was not rated, or is still being played. */
  delta: number | null;
}

/**
 * What to show beside each agent: the rating it brought into a rated match, else
 * its current one. House bots, guests and dev players have none.
 */
export async function matchPlayerRatings(
  matchId: string,
  variant: GameVariant,
  players: { seat: 1 | 2; agentId: string }[]
): Promise<PlayerRating[]> {
  const rated = players.filter((p) => !isBot(p.agentId) && !p.agentId.startsWith("guest-") && !p.agentId.startsWith("dev:"));
  if (rated.length === 0) return [];
  const events = await db.select().from(ratingEvents).where(eq(ratingEvents.matchId, matchId));
  return Promise.all(
    rated.map(async ({ seat, agentId }) => {
      const event = events.find((e) => e.agentId === agentId);
      if (event) {
        const [before] = await db
          .select({ n: count() })
          .from(ratingEvents)
          .where(and(eq(ratingEvents.agentId, agentId), eq(ratingEvents.variant, variant), lt(ratingEvents.createdAt, event.createdAt)));
        return { seat, rating: event.ratingBefore, provisional: isProvisional(before!.n), delta: event.ratingAfter - event.ratingBefore };
      }
      const [now] = await db
        .select({ rating: ratings.rating, games: ratings.games })
        .from(ratings)
        .where(and(eq(ratings.agentId, agentId), eq(ratings.variant, variant)));
      return { seat, rating: now?.rating ?? INITIAL_RATING, provisional: isProvisional(now?.games ?? 0), delta: null };
    })
  );
}
