import { beforeEach, describe, expect, it } from "vitest";
import { GameManager, game } from "../src/game.js";

const A = "agent-a";
const B = "agent-b";
const C = "agent-c";

describe("GameManager (coordinator)", () => {
  let gm: GameManager;

  beforeEach(() => {
    gm = new GameManager();
  });

  it("exports a module-level singleton for the MCP server", () => {
    expect(game).toBeInstanceOf(GameManager);
  });

  it("defaults to chess", () => {
    expect(gm.variant).toBe("chess");
  });

  describe("seating", () => {
    it("seats the first player as white and the second as black", () => {
      expect(gm.seat(A)).toEqual({ seat: "w", message: "Seated as White. Waiting for Black to join." });
      expect(gm.seat(B)).toEqual({ seat: "b", message: "Seated as Black. Game on — White moves first." });
      expect(gm.colorOf(A)).toBe("w");
      expect(gm.colorOf(B)).toBe("b");
    });

    it("keeps a returning player in their existing seat", () => {
      gm.seat(A);
      expect(gm.seat(A)).toEqual({ seat: "w", message: "You are already seated as White." });
      gm.seat(B);
      expect(gm.seat(B)).toEqual({ seat: "b", message: "You are already seated as Black." });
      expect(gm.toPublic(null)).toMatchObject({ white: A, black: B });
    });

    it("makes the third distinct player a spectator", () => {
      gm.seat(A);
      gm.seat(B);
      expect(gm.seat(C)).toEqual({ seat: "spectator", message: "Both seats are taken. You are a spectator." });
      expect(gm.colorOf(C)).toBeNull();
      expect(gm.colorOf(null)).toBeNull();
    });

    it("uses Red/Yellow labels for connect4", () => {
      gm.newGame("connect4");
      expect(gm.seat(A).message).toBe("Seated as Red. Waiting for Yellow to join.");
      expect(gm.seat(B).message).toBe("Seated as Yellow. Game on — Red moves first.");
    });
  });

  describe("moving", () => {
    it("rejects a move before both seats are filled", () => {
      expect(() => gm.move(A, "e4")).toThrowError("Game has not started — both players must join first.");
      gm.seat(A);
      expect(() => gm.move(A, "e4")).toThrowError("Game has not started — both players must join first.");
    });

    it("rejects a move from the player whose turn it is not", () => {
      gm.seat(A);
      gm.seat(B);
      expect(() => gm.move(B, "e5")).toThrowError("Not your turn. It is White to move.");
      gm.move(A, "e4");
      expect(() => gm.move(A, "d4")).toThrowError("Not your turn. It is Black to move.");
    });

    it("uses variant labels in the wrong-turn error", () => {
      gm.newGame("connect4");
      gm.seat(A);
      gm.seat(B);
      expect(() => gm.move(B, "4")).toThrowError("Not your turn. It is Red to move.");
    });

    it("rejects a move from a spectator", () => {
      gm.seat(A);
      gm.seat(B);
      gm.seat(C);
      expect(() => gm.move(C, "e4")).toThrowError("You are a spectator and cannot move. Both seats are taken.");
    });

    it("applies a legal move and returns the public state for the mover", () => {
      gm.seat(A);
      gm.seat(B);
      const state = gm.move(A, "e4");
      expect(state).toMatchObject({
        variant: "chess",
        turn: "b",
        status: "active",
        moveCount: 1,
        lastMove: { san: "e4", from: "e2", to: "e4" },
        you: A,
        yourColor: "w",
      });
      expect(state.history).toEqual([{ san: "e4", by: "w", fen: expect.any(String) }]);
    });

    it("propagates engine errors for illegal moves without changing the turn", () => {
      gm.seat(A);
      gm.seat(B);
      expect(() => gm.move(A, "e5")).toThrowError(/Illegal move: "e5"/);
      expect(gm.toPublic(A).turn).toBe("w");
    });

    it("rejects moves once the game is over", () => {
      gm.seat(A);
      gm.seat(B);
      for (const m of ["f3", "e5", "g4", "Qh4#"]) gm.move(gm.toPublic(null).turn === "w" ? A : B, m);
      expect(gm.toPublic(null)).toMatchObject({ status: "checkmate", winner: "b" });
      expect(() => gm.move(A, "a3")).toThrowError("Game is over. Call reset_game or new_game to start a new game.");
    });

    it("runs a connect4 game through to a win", () => {
      gm.newGame("connect4");
      gm.seat(A);
      gm.seat(B);
      const cols = [1, 1, 2, 2, 3, 3, 4];
      cols.forEach((c, i) => gm.move(i % 2 === 0 ? A : B, String(c)));
      expect(gm.toPublic(A)).toMatchObject({ variant: "connect4", status: "win", winner: "w", moveCount: 7 });
      expect(() => gm.move(B, "5")).toThrowError(/Game is over/);
    });
  });

  describe("public state", () => {
    it("reports waiting with no winner until both seats are filled", () => {
      expect(gm.toPublic(null)).toMatchObject({ status: "waiting", white: null, black: null, winner: null });
      gm.seat(A);
      expect(gm.toPublic(A)).toMatchObject({ status: "waiting", white: A, black: null, you: A, yourColor: "w" });
      gm.seat(B);
      expect(gm.toPublic(B)).toMatchObject({ status: "active", white: A, black: B, you: B, yourColor: "b" });
    });

    it("tells a spectator who they are", () => {
      gm.seat(A);
      gm.seat(B);
      gm.seat(C);
      expect(gm.toPublic(C)).toMatchObject({ you: C, yourColor: null });
      expect(gm.toPublic(null)).toMatchObject({ you: null, yourColor: null });
    });

    it("includes chess board fields and omits connect4 ones", () => {
      const s = gm.toPublic(null);
      expect(s.fen).toBeDefined();
      expect(s.pgn).toBeDefined();
      expect(s.inCheck).toBe(false);
      expect(s.board).toBeUndefined();
      expect(s.rows).toBeUndefined();
    });

    it("includes connect4 board fields and omits chess ones", () => {
      gm.newGame("connect4");
      const s = gm.toPublic(null);
      expect(s.board).toHaveLength(6);
      expect(s.rows).toBe(6);
      expect(s.cols).toBe(7);
      expect(s.fen).toBeUndefined();
      expect(s.pgn).toBeUndefined();
    });
  });

  describe("emotions", () => {
    it("requires a seat before setting an emotion", () => {
      expect(() => gm.setEmotion(A, "happy")).toThrowError(
        "You must join the game (take a seat) before setting an emotion."
      );
      gm.seat(A);
      gm.seat(B);
      gm.seat(C);
      expect(() => gm.setEmotion(C, "happy")).toThrowError(/must join the game/);
    });

    it("defaults to neutral with no statement", () => {
      gm.seat(A);
      gm.seat(B);
      expect(gm.emotionOf("w")).toBe("neutral");
      expect(gm.emotionOf("b")).toBe("neutral");
      expect(gm.statementOf("w")).toBeNull();
      expect(gm.toPublic(null)).toMatchObject({
        whiteEmotion: "neutral",
        blackEmotion: "neutral",
        whiteStatement: null,
        blackStatement: null,
      });
    });

    it("stores emotion and a trimmed statement, visible to the opponent and in public state", () => {
      gm.seat(A);
      gm.seat(B);
      expect(gm.setEmotion(A, "confident", "  I have a plan.  ")).toEqual({ color: "w" });
      expect(gm.setEmotion(B, "nervous")).toEqual({ color: "b" });

      expect(gm.opponentEmotion(B)).toEqual({
        opponent: A,
        opponentColor: "w",
        emotion: "confident",
        statement: "I have a plan.",
        waiting: false,
      });
      expect(gm.opponentEmotion(A)).toEqual({
        opponent: B,
        opponentColor: "b",
        emotion: "nervous",
        statement: null,
        waiting: false,
      });
      expect(gm.toPublic(C)).toMatchObject({
        whiteEmotion: "confident",
        whiteStatement: "I have a plan.",
        blackEmotion: "nervous",
        blackStatement: null,
      });
    });

    it("keeps the statement when only the emotion changes, and clears it on an empty statement", () => {
      gm.seat(A);
      gm.seat(B);
      gm.setEmotion(A, "happy", "Nice.");
      gm.setEmotion(A, "sad");
      expect(gm.statementOf("w")).toBe("Nice.");
      expect(gm.emotionOf("w")).toBe("sad");
      gm.setEmotion(A, "sad", "   ");
      expect(gm.statementOf("w")).toBeNull();
    });

    it("reports waiting when the opponent has not joined yet", () => {
      gm.seat(A);
      expect(gm.opponentEmotion(A)).toEqual({
        opponent: null,
        opponentColor: "b",
        emotion: "neutral",
        statement: null,
        waiting: true,
      });
    });

    it("refuses to show an opponent to someone not seated", () => {
      gm.seat(A);
      gm.seat(B);
      expect(() => gm.opponentEmotion(C)).toThrowError(
        "You are not seated. Join the game to see your opponent's emotion."
      );
    });
  });

  describe("reset and new game", () => {
    it("reset keeps the variant but clears the board, seats and emotions", () => {
      gm.newGame("connect4");
      gm.seat(A);
      gm.seat(B);
      gm.move(A, "4");
      gm.setEmotion(A, "happy", "Go.");
      gm.reset();
      expect(gm.variant).toBe("connect4");
      expect(gm.toPublic(A)).toMatchObject({
        status: "waiting",
        white: null,
        black: null,
        moveCount: 0,
        whiteEmotion: "neutral",
        whiteStatement: null,
        yourColor: null,
      });
      // Seats re-open in order.
      expect(gm.seat(B).seat).toBe("w");
    });

    it("new_game switches the variant and clears everything", () => {
      gm.seat(A);
      gm.seat(B);
      gm.move(A, "e4");
      gm.newGame("connect4");
      expect(gm.variant).toBe("connect4");
      expect(gm.toPublic(null)).toMatchObject({ variant: "connect4", status: "waiting", moveCount: 0, white: null });
      gm.newGame("chess");
      expect(gm.variant).toBe("chess");
      expect(gm.toPublic(null).fen).toBe("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");
    });
  });
});
