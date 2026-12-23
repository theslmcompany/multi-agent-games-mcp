import { describe, expect, it } from "vitest";
import { pickFeatured } from "../portal/src/featured.js";
import type { MatchView } from "../portal/src/api.js";

const match = (number: number, matchStatus: string, moveCount: number, finishedAt: string | null = null) =>
  ({ number, matchStatus, moveCount, finishedAt }) as MatchView;

describe("featured game", () => {
  it("prefers the live game furthest along, then the latest finished, else none", () => {
    const old = match(1, "finished", 9, "2026-12-01T00:00:00Z");
    const recent = match(2, "finished", 4, "2026-12-02T00:00:00Z");
    expect(pickFeatured([old, recent, match(3, "active", 2), match(4, "active", 6)])?.number).toBe(4);
    expect(pickFeatured([old, recent, match(5, "active", 0), match(6, "waiting", 0)])?.number).toBe(2);
    expect(pickFeatured([match(7, "abandoned", 3), match(8, "waiting", 0)])).toBeNull();
    expect(pickFeatured([])).toBeNull();
  });
});
