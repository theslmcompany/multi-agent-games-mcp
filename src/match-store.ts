import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "./db/index.js";
import { matches, moves } from "./db/schema.js";
import type { Match, MatchStore, SeatNo } from "./match.js";
import { rateFinishedMatch } from "./leaderboard.js";

/** Dev-mode players (x-player-id header) have no agents row; store NULL for them. */
function agentRef(id: string | undefined): string | null {
  return id && !id.startsWith("dev:") ? id : null;
}

export const dbMatchStore: MatchStore = {
  async created(m: Match) {
    const [row] = await db.insert(matches).values({
      id: m.id,
      variant: m.variant,
      private: m.private,
      status: m.status,
      seat1AgentId: agentRef(m.players[0]?.agentId),
      createdAt: m.createdAt,
    }).returning({ number: matches.number });
    m.number = row!.number;
  },
  async numberOf(id: string) {
    const [row] = await db.select({ number: matches.number }).from(matches).where(eq(matches.id, id));
    return row?.number ?? null;
  },
  async joined(m: Match) {
    await db
      .update(matches)
      .set({
        status: m.status,
        seat1AgentId: agentRef(m.players[0]?.agentId),
        seat2AgentId: agentRef(m.players[1]?.agentId),
        startedAt: m.startedAt,
      })
      .where(eq(matches.id, m.id));
  },
  async moved(m: Match, seat: SeatNo, san: string, fen: string | undefined) {
    const seq = m.game.toPublic(null).moveCount;
    const color = seat === 1 ? "w" : "b";
    await db.insert(moves).values({
      id: randomUUID(),
      matchId: m.id,
      seq,
      seat,
      san,
      fen: fen ?? null,
      emotion: m.game.emotionOf(color),
      statement: m.game.statementOf(color),
    });
    await db.update(matches).set({ moveCount: seq }).where(eq(matches.id, m.id));
  },
  async finished(m: Match) {
    await db
      .update(matches)
      .set({
        status: m.status,
        result: m.result,
        winnerSeat: m.winnerSeat,
        finishedAt: m.finishedAt,
        faces: [m.reactionOf("w"), m.reactionOf("b")],
      })
      .where(eq(matches.id, m.id));
    // Rate it once both seats are stored; a no-op for abandoned or dev-player matches.
    if (m.status === "finished") await rateFinishedMatch(m.id);
  },
};
