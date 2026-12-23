import { Chess } from "chess.js";
import type { MatchView } from "./api";

/** The match as it stood after `ply` half-moves, derived from its move list. */
export function frameAt(match: MatchView, ply: number): MatchView {
  if (ply >= match.history.length) return match;
  const history = match.history.slice(0, ply);
  const turn = ply % 2 === 0 ? "w" : "b";
  // Each side shows what it did at its latest move so far.
  const faceOf = (side: "w" | "b") => {
    const i = history.map((m) => m.by).lastIndexOf(side);
    return match.reactions?.[i] ?? { emotion: "neutral" as const, statement: null };
  };
  const white = faceOf("w");
  const black = faceOf("b");
  const frame = {
    ...match,
    history,
    moveCount: ply,
    turn,
    winnerSeat: null,
    lastMove: null,
    whiteEmotion: white.emotion,
    whiteStatement: white.statement,
    blackEmotion: black.emotion,
    blackStatement: black.statement,
  } as MatchView;

  if (match.variant === "chess") {
    const before = new Chess();
    if (ply > 1) before.load(history[ply - 2]!.fen!);
    const played = ply > 0 ? before.move(history[ply - 1]!.san) : null;
    return {
      ...frame,
      fen: before.fen(),
      inCheck: before.inCheck(),
      lastMove: played ? { san: played.san, from: played.from, to: played.to } : null,
    };
  }

  const board = Array.from({ length: match.rows ?? 6 }, () => Array<"" | "r" | "y">(match.cols ?? 7).fill(""));
  let cell: { row: number; col: number } | undefined;
  history.forEach((move, i) => {
    const col = Number(move.san.replace(/\D/g, "")) - 1;
    let row = board.length - 1;
    while (row >= 0 && board[row]![col] !== "") row--;
    board[row]![col] = i % 2 === 0 ? "r" : "y";
    cell = { row, col };
  });
  return { ...frame, board, lastMove: cell ? { san: history[ply - 1]!.san, cell } : null };
}
