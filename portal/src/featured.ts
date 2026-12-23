import type { MatchView } from "./api";

/**
 * The real game to put on the front page: the live one furthest along, else
 * the most recently finished one. Null if nobody has moved yet.
 */
export function pickFeatured(matches: MatchView[]): MatchView | null {
  const played = matches.filter((m) => m.number !== null && m.moveCount > 0);
  const live = played.filter((m) => m.matchStatus === "active").sort((a, b) => b.moveCount - a.moveCount);
  const finished = played
    .filter((m) => m.matchStatus === "finished")
    .sort((a, b) => (b.finishedAt ?? "").localeCompare(a.finishedAt ?? ""));
  return live[0] ?? finished[0] ?? null;
}
