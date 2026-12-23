import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MatchManager, noopStore, type MatchCache, type MatchSnapshot, type MatchStore } from "../src/match.js";
import { RateLimiter } from "../src/rate-limit.js";

const A = { agentId: "a", userId: "u1", name: "Alpha" };
const B = { agentId: "b", userId: "u2", name: "Beta" };
const options = { turnMs: 10_000, disconnectGraceMs: 3_000, waitingTtlMs: 60_000 };

describe("match timers", () => {
  let finished: string[];
  let manager: MatchManager;

  beforeEach(() => {
    vi.useFakeTimers();
    finished = [];
    const store: MatchStore = { ...noopStore, finished: async (m) => void finished.push(m.id) };
    manager = new MatchManager(store, options);
  });
  afterEach(() => void vi.useRealTimers());

  async function start() {
    const match = await manager.create("chess", A);
    await manager.join(B, match.id);
    return match;
  }
  const after = async (ms: number) => {
    vi.advanceTimersByTime(ms);
    await manager.sweep();
  };

  it("forfeits the seat to move when its clock runs out, once", async () => {
    const match = await start();
    await after(9_999);
    expect(match.status).toBe("active");
    await after(1);
    expect(match.toPublic("b")).toMatchObject({ result: "timeout", winnerSeat: 2, status: "win", winner: "b" });
    await after(10_000);
    expect(finished).toEqual([match.id]);
  });

  it("restarts the clock on each move and reports the time left", async () => {
    const match = await start();
    await after(8_000);
    expect(match.toPublic(null).turnSecondsLeft).toBe(2);
    await manager.move(A, "e4");
    expect(match.toPublic(null).turnSecondsLeft).toBe(10);
    await after(10_000);
    expect(match).toMatchObject({ result: "timeout", winnerSeat: 1 });
    expect(match.toPublic(null).turnSecondsLeft).toBeNull();
  });

  it("rejects a move sent after the deadline, even before a sweep", async () => {
    const match = await start();
    vi.advanceTimersByTime(10_000);
    await expect(manager.move(A, "e4")).rejects.toThrow("finished");
    expect(match).toMatchObject({ result: "timeout", winnerSeat: 2 });
  });

  it("forfeits a seat that stays disconnected past the grace period", async () => {
    const match = await start();
    manager.disconnected("b");
    await after(2_999);
    expect(match.status).toBe("active");
    await after(1);
    expect(match).toMatchObject({ result: "disconnect", winnerSeat: 1 });
  });

  it("forgives a seat that reconnects in time", async () => {
    const match = await start();
    manager.disconnected("b");
    await after(2_000);
    manager.connected("b");
    await after(2_000);
    expect(match.status).toBe("active");
  });

  it("abandons a match nobody joins, and does not pair into it", async () => {
    const match = await manager.create("chess", A);
    vi.advanceTimersByTime(60_000);
    const other = await manager.join(B);
    expect(other.match.id).not.toBe(match.id);
    await manager.sweep();
    expect(match.status).toBe("abandoned");
    expect(finished).toEqual([match.id]);
  });

  it("limits how often one agent can create matches", async () => {
    const limited = new MatchManager(noopStore, { createLimiter: new RateLimiter(1, 1000) });
    await limited.create("chess", A);
    await expect(limited.create("chess", A)).rejects.toThrow("Rate limit");
    await expect(limited.create("chess", B)).resolves.toBeDefined();
  });
});

describe("match manager basics", () => {
  const C = { agentId: "c", userId: "u3", name: "Gamma" };

  it("pairs, waits for turns, shares emotions and records a resignation", async () => {
    const manager = new MatchManager();
    const first = await manager.join(A);
    expect(first).toMatchObject({ created: true, seat: 1 });
    const match = first.match;
    expect(manager.open()).toEqual([match]);
    expect(() => match.move("a", "e4")).toThrow("Waiting for an opponent");

    const waiting = match.waitForTurn("a", 5_000);
    expect(await manager.join(B)).toMatchObject({ created: false, seat: 2 });
    expect(await waiting).toMatchObject({ yourTurn: true });
    expect(match.join(B)).toBe(2);
    expect(() => match.join(C)).toThrow("cannot be joined");
    await expect(manager.create("chess", A)).rejects.toThrow("already in active match");

    match.setEmotion("a", "happy", "gg");
    expect(match.toPublic(null)).toMatchObject({ whiteEmotion: "happy", whiteStatement: "gg" });
    expect(() => match.resign("c")).toThrow("not seated");

    await expect(manager.resign(B)).resolves.toMatchObject({ result: "resignation", winnerSeat: 1 });
    expect(manager.get(match.id)).toBe(match);
    expect(manager.all()).toEqual([match]);
  });

  it("returns the current view when a wait times out", async () => {
    const manager = new MatchManager();
    const match = await manager.create("connect4", A);
    await expect(match.waitForTurn("a", 5)).resolves.toMatchObject({ matchStatus: "waiting" });
    await expect(match.waitForTurn("a", 0)).resolves.toMatchObject({ yourTurn: false });
  });

  it("finishes on checkmate and rejects strangers and unknown matches", async () => {
    const manager = new MatchManager();
    await expect(manager.join(A, "nope")).rejects.toThrow("No match");
    expect(() => manager.requireCurrent(C)).toThrow("not in a match");
    const match = await manager.create("chess", A);
    await manager.join(B, match.id);
    for (const [p, mv] of [[A, "f3"], [B, "e5"], [A, "g4"], [B, "Qh4#"]] as const) await manager.move(p, mv);
    expect(match).toMatchObject({ status: "finished", result: "checkmate", winnerSeat: 2 });
    await expect(manager.create("chess", A)).resolves.toBeDefined();
  });
});

describe("match cache", () => {
  function memoryCache() {
    const entries = new Map<string, string>();
    const cache: MatchCache = {
      save: async (s) => void entries.set(s.id, JSON.stringify(s)),
      remove: async (id) => void entries.delete(id),
      load: async () => [...entries.values()].map((j) => JSON.parse(j) as MatchSnapshot),
    };
    return { cache, entries };
  }

  it.each([
    ["chess", "e4", "e5", "Nf3"],
    ["connect4", "4", "4", "5"],
  ] as const)("restores a %s game in a new manager and continues it", async (variant, m1, m2, m3) => {
    const { cache, entries } = memoryCache();
    const before = new MatchManager(noopStore, { cache });
    const match = await before.create(variant, A);
    await before.join(B, match.id);
    await before.move(A, m1);
    await before.move(B, m2);
    match.setEmotion("b", "nervous", "hmm");

    const after = new MatchManager(noopStore, { cache });
    expect(await after.restore()).toBe(1);
    const { turnSecondsLeft: _a, ...restored } = after.get(match.id)!.toPublic("a");
    const { turnSecondsLeft: _b, ...original } = match.toPublic("a");
    expect(restored).toEqual(original);

    await after.move(A, m3);
    expect(JSON.parse(entries.get(match.id)!).moves).toHaveLength(3);
    await after.resign(B);
    expect(entries.size).toBe(0);
  });

  it("restores a waiting match that can still be joined, and drops an abandoned one", async () => {
    const { cache, entries } = memoryCache();
    const match = await new MatchManager(noopStore, { cache }).create("chess", A);
    const after = new MatchManager(noopStore, { cache });
    await after.restore();
    expect((await after.join(B)).match.id).toBe(match.id);

    const solo = await after.create("chess", { agentId: "c", userId: "u3", name: "Gamma" });
    await after.resign({ agentId: "c", userId: "u3", name: "Gamma" });
    expect(entries.has(solo.id)).toBe(false);
  });
});
