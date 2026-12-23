import { describe, expect, it } from "vitest";
import { Connect4Engine } from "../src/engine.js";
import type { Disc } from "../src/types.js";

/** Drop discs into the given 1-based columns, alternating w (red) and b (yellow). */
function play(columns: Array<number | string>): Connect4Engine {
  const engine = new Connect4Engine();
  columns.forEach((c, i) => engine.move(i % 2 === 0 ? "w" : "b", String(c)));
  return engine;
}

/** Read a cell as (row, col) with row 0 at the top. */
function cell(engine: Connect4Engine, row: number, col: number): Disc {
  return engine.view().board![row][col];
}

// A full-board sequence with no four-in-a-row (found by exhaustive search).
const DRAW_SEQUENCE = [
  1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 5, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5,
  6, 6, 6, 6, 6, 6, 7, 7, 7, 7, 7, 7,
];

describe("Connect4Engine", () => {
  it("starts empty with red (w) to move on a 6x7 grid", () => {
    const e = new Connect4Engine();
    expect(e.variant).toBe("connect4");
    expect(e.turn()).toBe("w");
    expect(e.isGameOver()).toBe(false);
    const v = e.view();
    expect(v.rows).toBe(6);
    expect(v.cols).toBe(7);
    expect(v.board).toHaveLength(6);
    expect(v.board!.every((r) => r.length === 7 && r.every((c) => c === ""))).toBe(true);
    expect(v.status).toBe("active");
    expect(v.lastMove).toBeNull();
    expect(v.history).toEqual([]);
  });

  describe("dropping discs", () => {
    it("drops to the bottom of an empty column and records the move", () => {
      const e = play([4]);
      expect(cell(e, 5, 3)).toBe("r");
      expect(e.view().lastMove).toEqual({ san: "col 4", cell: { row: 5, col: 3 } });
      expect(e.view().history).toEqual([{ san: "col 4", by: "w" }]);
      expect(e.turn()).toBe("b");
    });

    it("stacks discs upward in the same column with alternating colours", () => {
      const e = play([4, 4, 4]);
      expect(cell(e, 5, 3)).toBe("r");
      expect(cell(e, 4, 3)).toBe("y");
      expect(cell(e, 3, 3)).toBe("r");
      expect(cell(e, 2, 3)).toBe("");
    });

    it('accepts "4", "col 4" and "c4" as the same column', () => {
      for (const input of ["4", "col 4", "c4", " Col 4 "]) {
        const e = play([input]);
        expect(cell(e, 5, 3)).toBe("r");
      }
    });

    it("rejects input without a column digit", () => {
      const e = new Connect4Engine();
      expect(() => e.move("w", "x")).toThrowError(/Invalid column "x"\. Drop into a column 1–7/);
      expect(() => e.move("w", "8")).toThrowError(/Invalid column "8"/);
      expect(() => e.move("w", "0")).toThrowError(/Invalid column "0"/);
      expect(e.view().history).toEqual([]);
    });

    it("rejects a drop into a full column and keeps the turn", () => {
      const e = play([1, 1, 1, 1, 1, 1]);
      expect(cell(e, 0, 0)).toBe("y");
      expect(e.turn()).toBe("w");
      expect(() => e.move("w", "1")).toThrowError(/Column 1 is full\. Choose another column \(1–7\)/);
      expect(e.turn()).toBe("w");
      expect(e.view().history).toHaveLength(6);
    });

    it("returns a copy of the board from view()", () => {
      const e = play([1]);
      const v = e.view();
      v.board![5][0] = "y";
      expect(cell(e, 5, 0)).toBe("r");
    });
  });

  describe("winning", () => {
    it("detects a horizontal win", () => {
      const e = play([1, 1, 2, 2, 3, 3, 4]);
      expect(e.isGameOver()).toBe(true);
      expect(e.view()).toMatchObject({ status: "win", winner: "w", drawReason: null });
    });

    it("detects a vertical win", () => {
      const e = play([1, 2, 1, 2, 1, 2, 1]);
      expect(e.view()).toMatchObject({ status: "win", winner: "w" });
    });

    it("detects a rising (bottom-left to top-right) diagonal win", () => {
      const e = play([1, 2, 2, 3, 3, 4, 3, 4, 4, 7, 4]);
      expect(e.view()).toMatchObject({ status: "win", winner: "w" });
    });

    it("detects a falling (bottom-right to top-left) diagonal win", () => {
      const e = play([7, 6, 6, 5, 5, 4, 5, 4, 4, 1, 4]);
      expect(e.view()).toMatchObject({ status: "win", winner: "w" });
    });

    it("lets yellow win too", () => {
      const e = play([1, 2, 1, 2, 1, 2, 7, 2]);
      expect(e.view()).toMatchObject({ status: "win", winner: "b" });
    });

    it("counts a four completed from the middle of the line", () => {
      // Red: 1, 2, 4 then 3 fills the gap.
      const e = play([1, 1, 2, 2, 4, 4, 3]);
      expect(e.view()).toMatchObject({ status: "win", winner: "w" });
    });

    it("does not switch the turn once the game is won", () => {
      const e = play([1, 1, 2, 2, 3, 3, 4]);
      expect(e.turn()).toBe("w");
    });

    it("does not treat three in a row as a win", () => {
      const e = play([1, 1, 2, 2, 3]);
      expect(e.isGameOver()).toBe(false);
      expect(e.view().status).toBe("active");
    });
  });

  describe("draw", () => {
    it("ends in a draw when the board is full with no winner", () => {
      const e = play(DRAW_SEQUENCE);
      expect(e.view().history).toHaveLength(42);
      expect(e.isGameOver()).toBe(true);
      expect(e.view()).toMatchObject({ status: "draw", winner: null, drawReason: "board full" });
    });

    it("is not over one move before the board fills", () => {
      const e = play(DRAW_SEQUENCE.slice(0, 41));
      expect(e.isGameOver()).toBe(false);
      expect(e.view().status).toBe("active");
    });
  });
});
