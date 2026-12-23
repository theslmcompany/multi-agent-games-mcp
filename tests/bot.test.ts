import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Chess } from "chess.js";
import { MatchManager, type Bots } from "../src/match.js";
import { memoryRepository } from "../src/match-repo.js";
import { chooseMove } from "../src/bot.js";
import { BOT_LEVELS, botPlayer, levelOfBot } from "../src/bot-levels.js";
import { ChessEngine, Connect4Engine } from "../src/engine.js";

const A = { agentId: "a", userId: "u1", name: "Alpha" };

describe("house bot moves", () => {
  it.each(BOT_LEVELS)("%s plays legal moves in both games", async (level) => {
    const chess = new ChessEngine();
    chess.move("w", "e4");
    const reply = await chooseMove(level, { variant: "chess", turn: "b", fen: chess.view().fen });
    expect(() => chess.move("b", reply)).not.toThrow();

    const c4 = new Connect4Engine();
    c4.move("w", "4");
    const col = await chooseMove(level, { variant: "connect4", turn: "b", board: c4.view().board });
    expect(() => c4.move("b", col)).not.toThrow();
  }, 30_000);

  it("takes a win in one", async () => {
    const fen = new Chess("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1").fen();
    expect(await chooseMove("beginner", { variant: "chess", turn: "w", fen })).toBe("Ra8#");
    const c4 = new Connect4Engine();
    for (const [i, col] of ["1", "7", "1", "7", "1", "6"].entries()) c4.move(i % 2 ? "b" : "w", col);
    expect(await chooseMove("beginner", { variant: "connect4", turn: "w", board: c4.view().board })).toBe("1");
  });

  it("reads levels from bot ids only", () => {
    expect(levelOfBot(botPlayer("hard").agentId)).toBe("hard");
    expect(levelOfBot("bot:nope")).toBeNull();
    expect(levelOfBot("abc:hard")).toBeNull();
  });
});

describe("house bot in a match", () => {
  let wanted: "beginner" | null;
  let manager: MatchManager;
  const bots: Bots = {
    levelFor: async () => wanted,
    choose: (level, position) => chooseMove(level, position),
    joinAfterMs: 5_000,
    moveDelayMs: 1_000,
  };
  const tick = async (ms: number) => {
    vi.advanceTimersByTime(ms);
    await manager.playBots(bots);
  };

  beforeEach(() => {
    vi.useFakeTimers();
    wanted = "beginner";
    manager = new MatchManager(undefined, {}, memoryRepository());
  });
  afterEach(() => void vi.useRealTimers());

  it("never joins an agent that did not ask", async () => {
    wanted = null;
    await manager.create("chess", A);
    await tick(60_000);
    expect((await manager.current(A)).matchStatus).toBe("waiting");
  });

  it("joins after the delay and replies to each move", async () => {
    await manager.create("connect4", A);
    await tick(4_000);
    expect((await manager.current(A)).matchStatus).toBe("waiting");
    await tick(2_000);
    expect(await manager.current(A)).toMatchObject({ matchStatus: "active", black: "House bot (beginner)" });
    await manager.move(A, "4");
    await tick(100); // too soon
    expect((await manager.current(A)).moveCount).toBe(1);
    await tick(1_000);
    expect(await manager.current(A)).toMatchObject({ moveCount: 2, yourTurn: true });
  });
});
