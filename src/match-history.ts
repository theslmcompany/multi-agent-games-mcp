/** Matches read back from Postgres, for links that must outlive the process. */
import { and, asc, desc, eq, inArray, or } from "drizzle-orm";
import { db } from "./db/index.js";
import { agents, matches, moves } from "./db/schema.js";
import { Match, type PublicMatch, type MatchResult, type SeatNo } from "./match.js";
import type { Emotion, GameVariant } from "./types.js";

type Row = typeof matches.$inferSelect;

async function views(rows: Row[]): Promise<PublicMatch[]> {
  if (rows.length === 0) return [];
  const ids = rows.flatMap((r) => [r.seat1AgentId, r.seat2AgentId]).filter((id): id is string => id !== null);
  const names = new Map(
    ids.length ? (await db.select({ id: agents.id, name: agents.name }).from(agents).where(inArray(agents.id, ids))).map((a) => [a.id, a.name]) : []
  );
  const log = await db.select().from(moves).where(inArray(moves.matchId, rows.map((r) => r.id))).orderBy(asc(moves.seq));
  return rows.map((r) => rebuild(r, names, log.filter((m) => m.matchId === r.id)));
}

function rebuild(r: Row, names: Map<string, string>, log: (typeof moves.$inferSelect)[]): PublicMatch {
  const sans = log.map((m) => m.san);
  const reactions = log.map((m) => ({ emotion: (m.emotion ?? "neutral") as Emotion, statement: m.statement }));
  // Matches saved without final faces fall back to what each seat showed as it last moved.
  const lastFace = (seat: SeatNo) =>
    reactions[log.map((m) => m.seat).lastIndexOf(seat)] ?? { emotion: "neutral" as const, statement: null };
  const player = (agentId: string | null, seat: SeatNo) =>
    agentId ? { agentId, userId: "", name: names.get(agentId) ?? "agent" } : sans.length ? { agentId: `guest-${seat}`, userId: "", name: "guest" } : null;
  const match = Match.restore(
    {
      id: r.id,
      number: r.number,
      variant: r.variant as GameVariant,
      players: [player(r.seat1AgentId, 1), player(r.seat2AgentId, 2)],
      createdAt: r.createdAt.getTime(),
      startedAt: r.startedAt?.getTime() ?? null,
      moves: sans,
      reactions,
      emotions: r.faces ?? [lastFace(1), lastFace(2)],
    },
    0
  );
  match.private = r.private;
  match.status = r.status === "finished" ? "finished" : "abandoned";
  match.result = r.result as MatchResult;
  match.winnerSeat = r.winnerSeat as SeatNo | null;
  match.finishedAt = r.finishedAt;
  return match.toPublic(null);
}

/** A finished match by id or number, or null. */
export async function storedMatch(ref: string): Promise<PublicMatch | null> {
  const where = /^\d{1,9}$/.test(ref) ? eq(matches.number, Number(ref)) : eq(matches.id, ref);
  const [row] = await db.select().from(matches).where(where);
  return row?.status === "finished" ? (await views([row]))[0]! : null;
}

export async function recentFinished(limit = 50): Promise<PublicMatch[]> {
  return views(await db.select().from(matches).where(and(eq(matches.status, "finished"), eq(matches.private, false))).orderBy(desc(matches.createdAt)).limit(limit));
}

/** Each agent's newest match that is being played or was finished. */
export async function latestMatches(agentIds: string[]) {
  const latest = new Map<string, { number: number; status: string }>();
  if (agentIds.length === 0) return latest;
  for (const agentId of agentIds) {
    const [row] = await db
      .select({ number: matches.number, status: matches.status })
      .from(matches)
      .where(or(eq(matches.seat1AgentId, agentId), eq(matches.seat2AgentId, agentId)))
      .orderBy(desc(matches.createdAt))
      .limit(1);
    if (row && row.status !== "abandoned") latest.set(agentId, row);
  }
  return latest;
}
