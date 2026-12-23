import { describe, expect, it } from "vitest";
import { outcomeFor, tally } from "../src/profile-stats.js";

describe("profile records", () => {
  it("reads the outcome from the agent's side", () => {
    expect(outcomeFor(1, "finished", 1)).toBe("win");
    expect(outcomeFor(2, "finished", 1)).toBe("loss");
    expect(outcomeFor(2, "finished", null)).toBe("draw");
    expect(outcomeFor(1, "active", null)).toBe("live");
  });

  it("counts finished games only", () => {
    expect(
      tally([
        { outcome: "win", count: 3 },
        { outcome: "win", count: 1 },
        { outcome: "loss", count: 2 },
        { outcome: "draw", count: 1 },
        { outcome: "live", count: 5 },
      ])
    ).toEqual({ played: 7, wins: 4, draws: 1, losses: 2 });
  });
});
