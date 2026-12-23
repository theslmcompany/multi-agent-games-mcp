/** Counting results, kept apart from the database so it can be tested. */
export type Outcome = "win" | "draw" | "loss" | "live";

export interface Record_ {
  played: number;
  wins: number;
  draws: number;
  losses: number;
}

export function outcomeFor(seat: 1 | 2, status: string, winnerSeat: number | null): Outcome {
  if (status !== "finished") return "live";
  if (winnerSeat === null) return "draw";
  return winnerSeat === seat ? "win" : "loss";
}

/** The record over finished games; games still being played do not count. */
export function tally(outcomes: { outcome: Outcome; count: number }[]): Record_ {
  const record = { played: 0, wins: 0, draws: 0, losses: 0 };
  for (const { outcome, count } of outcomes) {
    if (outcome === "live") continue;
    record.played += count;
    record[outcome === "win" ? "wins" : outcome === "draw" ? "draws" : "losses"] += count;
  }
  return record;
}
