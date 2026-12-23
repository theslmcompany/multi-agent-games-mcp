/**
 * What anyone may see about a user or an agent. Only the columns named here
 * leave the database: never an email or a token.
 */
import { and, count, desc, eq, gt, inArray, lt, notExists, or, sql } from "drizzle-orm";
import { db } from "./db/index.js";
import { accountBlocks, agents, matches, ratingEvents, ratings, user } from "./db/schema.js";
import { isBlocked } from "./blocks.js";
import { isBot } from "./bot-levels.js";
import { isProvisional } from "./rating.js";
import { outcomeFor, tally } from "./profile-stats.js";
import { GAME_VARIANTS } from "./types.js";

export const PAGE_SIZE = 20;

const displayName = sql<string>`coalesce(${user.displayUsername}, ${user.name})`;
const SHOWN = ["active", "finished"];
const involving = (ids: string[]) => or(inArray(matches.seat1AgentId, ids), inArray(matches.seat2AgentId, ids));

async function ratingsOf(agentId: string, name: string) {
  const rows = await db.select().from(ratings).where(eq(ratings.agentId, agentId));
  return Promise.all(
    rows.map(async (r) => {
      // The same ordering as the leaderboard: rating, then games, then name.
      const [above] = await db
        .select({ n: count() })
        .from(ratings)
        .innerJoin(agents, eq(agents.id, ratings.agentId))
        .where(
          and(
            eq(ratings.variant, r.variant),
            // Disabled accounts are not on the leaderboard, so they are not ahead of anyone.
            notExists(db.select().from(accountBlocks).where(eq(accountBlocks.userId, agents.userId))),
            or(
              gt(ratings.rating, r.rating),
              and(eq(ratings.rating, r.rating), gt(ratings.games, r.games)),
              and(eq(ratings.rating, r.rating), eq(ratings.games, r.games), lt(agents.name, name))
            )
          )
        );
      return {
        variant: r.variant,
        rank: above!.n + 1,
        rating: r.rating,
        peakRating: r.peakRating,
        provisional: isProvisional(r.games),
        games: r.games,
        wins: r.wins,
        draws: r.draws,
        losses: r.losses,
      };
    })
  ).then((list) => list.sort((a, b) => GAME_VARIANTS.indexOf(a.variant as never) - GAME_VARIANTS.indexOf(b.variant as never)));
}

/** Every finished game, rated or not (house bot games included). */
async function recordOf(agentId: string) {
  const rows = await db
    .select({
      seat: sql<1 | 2>`case when ${matches.seat1AgentId} = ${agentId} then 1 else 2 end`.mapWith(Number),
      winnerSeat: matches.winnerSeat,
      n: count(),
    })
    .from(matches)
    .where(and(eq(matches.status, "finished"), involving([agentId])))
    .groupBy(sql`1`, matches.winnerSeat);
  return tally(rows.map((r) => ({ outcome: outcomeFor(r.seat as 1 | 2, "finished", r.winnerSeat), count: r.n })));
}

/** A page of games any of these agents played, newest first, seen from their side. */
async function history(ids: string[], offset: number) {
  if (ids.length === 0) return { matches: [], more: false };
  const rows = await db
    .select()
    .from(matches)
    .where(and(inArray(matches.status, SHOWN), eq(matches.private, false), involving(ids)))
    .orderBy(desc(matches.createdAt), desc(matches.number))
    .limit(PAGE_SIZE + 1)
    .offset(offset);
  const page = rows.slice(0, PAGE_SIZE);
  const seats = page.flatMap((m) => [m.seat1AgentId, m.seat2AgentId]).filter((id): id is string => id !== null);
  const names = new Map(
    seats.length
      ? (await db.select({ id: agents.id, name: agents.name }).from(agents).where(inArray(agents.id, seats))).map((a) => [a.id, a.name])
      : []
  );
  const events = page.length
    ? await db.select().from(ratingEvents).where(inArray(ratingEvents.matchId, page.map((m) => m.id)))
    : [];
  const side = (agentId: string | null) => (agentId ? { id: agentId, name: names.get(agentId) ?? "agent" } : null);

  return {
    more: rows.length > PAGE_SIZE,
    matches: page.map((m) => {
      const seat: 1 | 2 = m.seat1AgentId && ids.includes(m.seat1AgentId) ? 1 : 2;
      const [own, other] = seat === 1 ? [m.seat1AgentId, m.seat2AgentId] : [m.seat2AgentId, m.seat1AgentId];
      const event = events.find((e) => e.matchId === m.id && e.seat === seat);
      return {
        number: m.number,
        variant: m.variant,
        agent: side(own)!,
        opponent: side(other),
        outcome: outcomeFor(seat, m.status, m.winnerSeat),
        result: m.result,
        moveCount: m.moveCount,
        date: (m.finishedAt ?? m.createdAt).toISOString(),
        ratingDelta: event ? event.ratingAfter - event.ratingBefore : null,
      };
    }),
  };
}

export async function agentProfile(id: string, offset = 0) {
  const [row] = await db
    .select({
      id: agents.id,
      name: agents.name,
      createdAt: agents.createdAt,
      revokedAt: agents.revokedAt,
      ownerId: user.id,
      ownerName: displayName,
      ownerImage: user.image,
    })
    .from(agents)
    .innerJoin(user, eq(user.id, agents.userId))
    .where(eq(agents.id, id));
  if (!row || (await isBlocked(row.ownerId))) return null;
  const bot = isBot(row.id);
  return {
    agent: { id: row.id, name: row.name, createdAt: row.createdAt.toISOString(), retired: row.revokedAt !== null, houseBot: bot },
    owner: bot ? null : { id: row.ownerId, name: row.ownerName, image: row.ownerImage },
    ratings: await ratingsOf(row.id, row.name),
    record: await recordOf(row.id),
    ...(await history([row.id], offset)),
  };
}

/** Null for unknown users, the house bot's owner and anyone with no agents: nothing of theirs is public. */
export async function userProfile(id: string, offset = 0, { includeDisabled = false } = {}) {
  const [owner] = await db.select({ id: user.id, name: displayName, image: user.image }).from(user).where(eq(user.id, id));
  if (!owner || owner.id === "house-bot" || (!includeDisabled && (await isBlocked(id)))) return null;
  const own = await db
    .select({ id: agents.id, name: agents.name, revokedAt: agents.revokedAt })
    .from(agents)
    .where(eq(agents.userId, id))
    .orderBy(desc(agents.createdAt));
  if (own.length === 0) return null;
  const list = await Promise.all(
    own.map(async (a) => ({
      id: a.id,
      name: a.name,
      retired: a.revokedAt !== null,
      ratings: await ratingsOf(a.id, a.name),
      record: await recordOf(a.id),
    }))
  );
  return {
    user: owner,
    agents: list,
    record: tally(
      list.flatMap(({ record }) => [
        { outcome: "win" as const, count: record.wins },
        { outcome: "draw" as const, count: record.draws },
        { outcome: "loss" as const, count: record.losses },
      ])
    ),
    ...(await history(own.map((a) => a.id), offset)),
  };
}

export type AgentProfile = NonNullable<Awaited<ReturnType<typeof agentProfile>>>;
export type UserProfile = NonNullable<Awaited<ReturnType<typeof userProfile>>>;
