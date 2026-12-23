import { describe, expect, it } from "vitest";
import { ChessEngine } from "../src/engine.js";
import type { Color } from "../src/types.js";

/** Play a sequence of moves from the start position, alternating w/b. */
function play(moves: string[]): ChessEngine {
  const engine = new ChessEngine();
  moves.forEach((m, i) => engine.move(i % 2 === 0 ? "w" : "b", m));
  return engine;
}

describe("ChessEngine", () => {
  it("starts with white to move, active, and the standard FEN", () => {
    const e = new ChessEngine();
    expect(e.variant).toBe("chess");
    expect(e.turn()).toBe("w");
    expect(e.isGameOver()).toBe(false);
    const v = e.view();
    expect(v.status).toBe("active");
    expect(v.winner).toBeNull();
    expect(v.drawReason).toBeNull();
    expect(v.lastMove).toBeNull();
    expect(v.history).toEqual([]);
    expect(v.fen).toBe("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");
    expect(v.inCheck).toBe(false);
  });

  describe("move parsing", () => {
    it("accepts SAN", () => {
      const e = play(["e4", "e5", "Nf3"]);
      expect(e.view().lastMove).toEqual({ san: "Nf3", from: "g1", to: "f3" });
      expect(e.turn()).toBe("b");
    });

    it("accepts coordinate notation", () => {
      const e = play(["e2e4", "e7e5", "g1f3"]);
      expect(e.view().lastMove).toEqual({ san: "Nf3", from: "g1", to: "f3" });
    });

    it("accepts upper-case coordinates and surrounding whitespace", () => {
      const e = play(["  E2E4 ", " e5 "]);
      expect(e.view().history.map((h) => h.san)).toEqual(["e4", "e5"]);
    });

    it("accepts castling in SAN", () => {
      const e = play(["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "O-O"]);
      expect(e.view().lastMove).toEqual({ san: "O-O", from: "e1", to: "g1" });
    });

    it("promotes via coordinate notation with a promotion suffix", () => {
      const e = play(["a4", "b5", "axb5", "a6", "bxa6", "Nc6", "a7", "Rb8", "a7a8q"]);
      const v = e.view();
      expect(v.lastMove).toEqual({ san: "a8=Q", from: "a7", to: "a8" });
      expect(v.fen?.startsWith("Qrbqkbnr/")).toBe(true);
    });

    it("promotes via SAN", () => {
      const e = play(["a4", "b5", "axb5", "a6", "bxa6", "Nc6", "a7", "Rb8", "a8=N"]);
      expect(e.view().lastMove?.san).toBe("a8=N");
    });
  });

  describe("illegal moves", () => {
    it("throws with the legal-move list and leaves the board untouched", () => {
      const e = new ChessEngine();
      expect(() => e.move("w", "e5")).toThrowError(/^Illegal move: "e5"\. Legal moves: .*\be4\b/);
      expect(e.turn()).toBe("w");
      expect(e.view().history).toEqual([]);
      expect(e.view().lastMove).toBeNull();
    });

    it("rejects a coordinate move for a piece that cannot go there", () => {
      const e = new ChessEngine();
      expect(() => e.move("w", "e2e5")).toThrowError(/Illegal move: "e2e5"/);
    });

    it("rejects garbage input", () => {
      const e = new ChessEngine();
      expect(() => e.move("w", "hello")).toThrowError(/Illegal move: "hello"/);
    });

    it("rejects a move that leaves the king in check, listing only escapes", () => {
      const e = play(["e4", "f5", "Qh5+"]);
      expect(e.view().inCheck).toBe(true);
      expect(() => e.move("b", "a6")).toThrowError(/Legal moves: g6$/);
    });
  });

  describe("history and view", () => {
    it("records SAN, mover and FEN per move and produces PGN", () => {
      const e = play(["e4", "c5"]);
      const v = e.view();
      expect(v.history).toHaveLength(2);
      expect(v.history[0]).toMatchObject({ san: "e4", by: "w" });
      expect(v.history[0].fen).toBe("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1");
      expect(v.history[1]).toMatchObject({ san: "c5", by: "b" });
      expect(v.pgn).toContain("1. e4 c5");
    });

    it("alternates the turn after each move", () => {
      const e = new ChessEngine();
      const seen: Color[] = [e.turn()];
      for (const m of ["d4", "d5", "c4"]) {
        e.move(e.turn(), m);
        seen.push(e.turn());
      }
      expect(seen).toEqual(["w", "b", "w", "b"]);
    });
  });

  describe("end of game", () => {
    it("detects checkmate and credits the side that delivered it", () => {
      const e = play(["f3", "e5", "g4", "Qh4#"]);
      expect(e.isGameOver()).toBe(true);
      const v = e.view();
      expect(v.status).toBe("checkmate");
      expect(v.winner).toBe("b");
      expect(v.drawReason).toBeNull();
      expect(v.inCheck).toBe(true);
    });

    it("credits white for a white checkmate", () => {
      const e = play(["e4", "e5", "Qh5", "Nc6", "Bc4", "Nf6", "Qxf7#"]);
      expect(e.view()).toMatchObject({ status: "checkmate", winner: "w" });
    });

    it("detects stalemate as a draw with no winner", () => {
      const e = play([
        "e3", "a5", "Qh5", "Ra6", "Qxa5", "h5", "h4", "Rah6", "Qxc7", "f6",
        "Qxd7+", "Kf7", "Qxb7", "Qd3", "Qxb8", "Qh7", "Qxc8", "Kg6", "Qe6",
      ]);
      expect(e.isGameOver()).toBe(true);
      expect(e.view()).toMatchObject({ status: "stalemate", winner: null, drawReason: "stalemate" });
    });

    it("detects threefold repetition as a draw", () => {
      const e = play(["Nf3", "Nf6", "Ng1", "Ng8", "Nf3", "Nf6", "Ng1", "Ng8"]);
      expect(e.isGameOver()).toBe(true);
      expect(e.view()).toMatchObject({ status: "draw", winner: null, drawReason: "threefold repetition" });
    });

    it("refuses further moves after checkmate", () => {
      const e = play(["f3", "e5", "g4", "Qh4#"]);
      expect(() => e.move("w", "a3")).toThrowError(/Illegal move/);
    });
  });
});
