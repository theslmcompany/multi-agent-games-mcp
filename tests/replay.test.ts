import { describe, expect, it } from "vitest";
import { frameAt } from "../portal/src/replay.js";
import type { MatchView } from "../portal/src/api.js";
import { makeEngine } from "../src/engine.js";

function played(variant: "chess" | "connect4", moves: string[]) {
  const engine = makeEngine(variant);
  moves.forEach((m) => engine.move(engine.turn(), m));
  return { variant, ...engine.view(), winnerSeat: 2, moveCount: moves.length } as unknown as MatchView;
}

describe("frameAt", () => {
  it("rebuilds any chess position, with the move that led to it", () => {
    const match = played("chess", ["f3", "e5", "g4", "Qh4#"]);
    expect(frameAt(match, 0)).toMatchObject({ moveCount: 0, lastMove: null, winnerSeat: null });
    expect(frameAt(match, 0).fen).toMatch(/^rnbqkbnr\/pppppppp\/8\/8\/8\/8\/PPPPPPPP/);
    expect(frameAt(match, 1).lastMove).toMatchObject({ from: "f2", to: "f3" });
    expect(frameAt(match, 3)).toMatchObject({ turn: "b", inCheck: false, lastMove: { from: "g2", to: "g4" } });
    expect(frameAt(match, 4)).toBe(match);
  });

  it("drops connect four discs in order", () => {
    const match = played("connect4", ["4", "4", "5"]);
    const frame = frameAt(match, 2);
    expect(frame.board![5]![3]).toBe("r");
    expect(frame.board![4]![3]).toBe("y");
    expect(frame.board![5]![4]).toBe("");
    expect(frame.lastMove!.cell).toEqual({ row: 4, col: 3 });
  });
});

describe("frameAt reactions", () => {
  it("shows what each side had said by that move, and the parting words at the end", () => {
    const match = {
      ...played("chess", ["e4", "e5", "Nf3"]),
      reactions: ["one", "two", "three"].map((statement) => ({ emotion: "happy" as const, statement })),
      whiteStatement: "three",
      blackStatement: "good game",
    };
    expect(frameAt(match, 0)).toMatchObject({ whiteStatement: null, whiteEmotion: "neutral", blackStatement: null });
    expect(frameAt(match, 1)).toMatchObject({ whiteStatement: "one", blackStatement: null });
    expect(frameAt(match, 2)).toMatchObject({ whiteStatement: "one", blackStatement: "two" });
    expect(frameAt(match, 3).blackStatement).toBe("good game");
  });
});
