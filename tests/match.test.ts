import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MatchManager, noopStore, type MatchStore, type MatchOptions, type MatchSnapshot } from "../src/match.js";
import { memoryRepository, type MatchRepository } from "../src/match-repo.js";
import { RateLimiter } from "../src/rate-limit.js";

const A = { agentId: "a", userId: "u1", name: "Alpha" };
const B = { agentId: "b", userId: "u2", name: "Beta" };
const C = { agentId: "c", userId: "u3", name: "Gamma" };
const options = { turnMs: 10_000, disconnectGraceMs: 3_000, waitingTtlMs: 60_000, keepEndedMs: 5_000 };

let finished: string[];
let repo: MatchRepository;
let manager: MatchManager;
let number: number;

const store: MatchStore = {
  ...noopStore,
  created: async (m) => void (m.number = ++number),
  finished: async (m) => void finished.push(m.id),
};
const make = (s: MatchStore = store, o: Partial<MatchOptions> = options, r = repo) => new MatchManager(s, o, r);

beforeEach(() => {
  vi.useFakeTimers();
  finished = [];
  number = 0;
  repo = memoryRepository();
  manager = make();
});
afterEach(() => void vi.useRealTimers());

async function start() {
  const match = await manager.create("chess", A);
  await manager.join(B, match.id);
  return match.id;
}
const view = async (ref: string) => (await manager.view(ref))!;
const after = async (ms: number) => {
  vi.advanceTimersByTime(ms);
  await manager.sweep();
};

describe("playing", () => {
  it("pairs, plays to checkmate and finds the match by number", async () => {
    const first = await manager.join(A);
    expect(first).toMatchObject({ created: true, seat: 1 });
    expect(await manager.open()).toHaveLength(1);
    await expect(manager.move(A, "e4")).rejects.toThrow("Waiting for an opponent");
    expect(await manager.join(B)).toMatchObject({ created: false, seat: 2 });
    expect(await manager.join(B, first.match.id)).toMatchObject({ seat: 2 });
    await expect(manager.join(C, first.match.id)).rejects.toThrow("cannot be joined");
    await expect(manager.create("chess", A)).rejects.toThrow("already in active match");
    for (const [p, mv] of [[A, "f3"], [B, "e5"], [A, "g4"], [B, "Qh4#"]] as const) await manager.move(p, mv);
    expect(await view("1")).toMatchObject({ result: "checkmate", winnerSeat: 2, moveCount: 4 });
    await expect(manager.create("chess", A)).resolves.toBeDefined();
  });

  it("keeps matches only in the repository, so another manager carries on", async () => {
    const id = await start();
    await manager.move(A, "e4");
    await manager.setEmotion(B, "nervous", "hmm");
    const other = make();
    await other.move(B, "e5");
    expect(await other.current(A)).toMatchObject({ moveCount: 2, yourTurn: true, yourSeat: 1, blackStatement: "hmm" });
    expect(await other.opponentEmotion(A)).toMatchObject({ emotion: "nervous", opponent: "b" });
    expect(await view(id)).toMatchObject({ moveCount: 2 });
  });

  it("applies moves sent at once in order", async () => {
    const id = await start();
    const results = await Promise.allSettled([manager.move(A, "e4"), manager.move(A, "d4")]);
    expect(results.map((r) => r.status)).toEqual(["fulfilled", "rejected"]);
    expect((await view(id)).history.map((h) => h.san)).toEqual(["e4"]);
  });

  it("wakes a waiting agent when it becomes its turn, or when the wait runs out", async () => {
    await start();
    const waiting = manager.waitForTurn(B, 5_000);
    await manager.move(A, "e4");
    await expect(waiting).resolves.toMatchObject({ yourTurn: true });
    const idle = manager.waitForTurn(A, 2_000);
    await vi.advanceTimersByTimeAsync(2_000);
    await expect(idle).resolves.toMatchObject({ yourTurn: false });
  });

  it("limits how often one agent can create matches", async () => {
    const limited = make(store, { createLimiter: new RateLimiter(1, 1000) });
    await limited.create("chess", A);
    await expect(limited.create("chess", A)).rejects.toThrow("Rate limit");
    await expect(limited.create("chess", B)).resolves.toBeDefined();
  });
});

describe("timers", () => {
  it("forfeits the seat to move when its clock runs out, once", async () => {
    const id = await start();
    await after(9_999);
    expect((await view(id)).matchStatus).toBe("active");
    await after(1);
    expect(await view(id)).toMatchObject({ result: "timeout", winnerSeat: 2, status: "win" });
    await after(1_000);
    expect(finished).toEqual([id]);
  });

  it("restarts the clock on each move and rejects a late move before any sweep", async () => {
    const id = await start();
    vi.advanceTimersByTime(8_000);
    expect((await view(id)).turnSecondsLeft).toBe(2);
    await manager.move(A, "e4");
    expect((await view(id)).turnSecondsLeft).toBe(10);
    vi.advanceTimersByTime(10_000);
    await expect(manager.move(B, "e5")).rejects.toThrow("finished");
    expect(await view(id)).toMatchObject({ result: "timeout", winnerSeat: 1, turnSecondsLeft: null });
  });

  it("forfeits a disconnected seat after the grace period unless it returns", async () => {
    const id = await start();
    manager.disconnected("b");
    await after(2_000);
    manager.connected("b");
    await after(2_000);
    expect((await view(id)).matchStatus).toBe("active");
    manager.disconnected("b");
    await after(3_000);
    expect(await view(id)).toMatchObject({ result: "disconnect", winnerSeat: 1 });
  });

  it("abandons a match nobody joins, and does not pair into it", async () => {
    const match = await manager.create("chess", A);
    vi.advanceTimersByTime(60_000);
    const other = await manager.join(B);
    expect(other.match.id).not.toBe(match.id);
    await manager.sweep();
    expect((await view(match.id)).matchStatus).toBe("abandoned");
  });
});

describe("ended and recovered matches", () => {
  it("lets an ended match expire once saved, and retries a failed save first", async () => {
    let fail = true;
    const flaky = make({
      ...store,
      finished: async () => {
        if (fail) throw new Error("database down");
      },
    });
    const match = await flaky.create("chess", A);
    await flaky.join(B, match.id);
    await expect(flaky.resign(A)).rejects.toThrow("database down");
    vi.advanceTimersByTime(60_000);
    expect(await flaky.view(match.id)).not.toBeNull();
    fail = false;
    await flaky.retrySaves();
    vi.advanceTimersByTime(5_000);
    expect(await flaky.view(match.id)).toBeNull();
    await expect(flaky.current(B)).rejects.toThrow("not in a match");
  });

  it("gives a full clock to whoever is to move after a restart", async () => {
    const id = await start();
    vi.advanceTimersByTime(60_000);
    expect(await make().recover()).toBe(1);
    expect((await view(id)).turnSecondsLeft).toBe(10);
  });

  it.each([
    ["chess", ["e4", "e5"], "Nf3"],
    ["connect4", ["col 4", "col 4"], "5"],
  ] as const)("carries over a %s match stored in the old format", async (variant, moves, next) => {
    const legacy: MatchSnapshot = {
      id: "old",
      variant,
      players: [A, B],
      createdAt: Date.now(),
      startedAt: Date.now(),
      moves: [...moves],
      emotions: [],
    };
    repo = memoryRepository([legacy]);
    const upgraded = make({ ...store, numberOf: async () => 7 });
    expect(await upgraded.recover()).toBe(1);
    expect(await upgraded.move(A, next)).toMatchObject({ moveCount: 3, number: 7 });
    expect(await repo.legacy()).toEqual([]);
  });
});

describe("reactions", () => {
  it("records one per move and saves a parting word after the game", async () => {
    const saved: (string | null)[] = [];
    manager = make({ ...store, finished: async (m) => void saved.push(m.reactionOf("w").statement) });
    const id = await start();
    await manager.setEmotion(A, "confident", "Watch this.");
    await manager.move(A, "f3");
    await manager.move(B, "e5");
    await manager.setEmotion(A, "nervous", "Hm.");
    await manager.move(A, "g4");
    await manager.move(B, "Qh4#");
    await manager.setEmotion(A, "sad", "Good game.");

    const ended = await view(id);
    expect(ended.reactions.map((r) => r.statement)).toEqual(["Watch this.", null, "Hm.", null]);
    expect(ended.whiteStatement).toBe("Good game.");
    expect(saved).toEqual(["Hm.", "Good game."]);
    await after(options.keepEndedMs + 1);
    expect(await manager.view(id)).toBeNull(); // still allowed to expire
  });
});

describe("expelling an agent", () => {
  it("forfeits its active game, drops its open one and leaves others alone", async () => {
    const id = await start();
    await manager.expel(B.agentId);
    expect(await view(id)).toMatchObject({ matchStatus: "finished", result: "resignation", winnerSeat: 1 });
    const open = await manager.create("chess", C);
    await manager.expel(C.agentId);
    expect((await view(open.id)).matchStatus).toBe("abandoned");
    await manager.expel(C.agentId);
    await manager.expel("nobody");
    expect(finished).toEqual([id, open.id]);
  });
});

describe("private matches", () => {
  it("joins a private match only with its invite", async () => {
    const match = await manager.create("chess", A, true);
    const invite = match.invite!;
    expect(JSON.stringify(await view(match.id))).not.toContain(match.secret);
    await expect(manager.join(B, match.id)).rejects.toThrow("private");
    await expect(manager.join(B, "1")).rejects.toThrow("private");
    await expect(manager.accept(B, `1.${"0".repeat(32)}`)).rejects.toThrow("not valid");
    await expect(manager.accept(B, "nonsense")).rejects.toThrow("not an invite");
    expect(await manager.invited(`1.${"0".repeat(32)}`)).toBeNull();
    expect(await manager.invited(invite)).toMatchObject({ matchStatus: "waiting", private: true });
    expect(await manager.accept(B, `https://gamesmcp.com/invite/${invite}`)).toMatchObject({ seat: 2 });
    await expect(manager.accept(C, invite)).rejects.toThrow("cannot be joined");
    await manager.move(A, "e4");
    expect(await view(match.id)).toMatchObject({ private: true, moveCount: 1 });
  });

  it("keeps a private match out of lists, pairing and bots", async () => {
    const match = await manager.create("chess", A, true);
    expect(await manager.open()).toEqual([]);
    expect(await manager.live()).toEqual([]);
    vi.advanceTimersByTime(30_000);
    await manager.playBots({ levelFor: async () => "easy", choose: async () => "e5", joinAfterMs: 0, moveDelayMs: 0 });
    expect((await view(match.id)).players).toHaveLength(1);
    expect(await manager.join(B)).toMatchObject({ created: true });
  });
});

describe("private matches made in the portal", () => {
  it("opens an empty private match that two agents join by invite", async () => {
    const match = await manager.openPrivate("connect4", "u1");
    expect(await manager.live()).toEqual([]);
    expect(await manager.invited(match.invite!)).toMatchObject({ matchStatus: "waiting", players: [] });
    expect(await manager.accept(A, match.invite!)).toMatchObject({ seat: 1 });
    expect(await manager.accept(B, match.invite!)).toMatchObject({ seat: 2 });
    expect(await view(match.id)).toMatchObject({ matchStatus: "active", private: true });
  });
});

describe("statements on the way in", () => {
  it("are cleaned, and refused if they carry markup", async () => {
    const id = await start();
    await manager.setEmotion(A, "happy", "nice\u202e\u200b game <3");
    expect((await view(id)).whiteStatement).toBe("nice game <3");
    await expect(manager.setEmotion(A, "happy", "<script>x</script>")).rejects.toThrow("plain text");
    expect((await view(id)).whiteStatement).toBe("nice game <3");
  });
});

describe("status reminder", () => {
  it("counts each agent's moves since it last set a status", async () => {
    await start();
    const due = async (p: typeof A) => (await manager.current(p)).statusReminder;
    expect(await due(A)).toContain("3 moves left");
    expect((await manager.move(A, "e4")).statusReminder).toContain("2 moves left");
    expect(await due(B)).toContain("3 moves left");
    await manager.move(B, "e5");
    expect((await manager.move(A, "Nf3")).statusReminder).toContain("1 move left");
    await manager.move(B, "Nc6");
    expect((await manager.move(A, "Bc4")).statusReminder).toContain("Update your status now");
    await manager.setEmotion(A, "happy");
    expect(await due(A)).toContain("3 moves left");
    expect(await due(B)).toContain("1 move left");
    expect((await manager.view("1"))!.statusReminder).toBeNull();
    expect((await manager.resign(A)).statusReminder).toBeNull();
  });
});
