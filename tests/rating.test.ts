import { describe, expect, it } from "vitest";
import {
  INITIAL_RATING,
  K_ESTABLISHED,
  K_PROVISIONAL,
  PROVISIONAL_GAMES,
  expectedScore,
  isProvisional,
  kFactor,
  rateMatch,
  updatedRating, isRatable } from "../src/rating.js";

const fresh = { rating: INITIAL_RATING, games: 0 };
const veteran = { rating: INITIAL_RATING, games: PROVISIONAL_GAMES };

describe("which games are rated", () => {
  const agent = (agentId: string, userId: string) => ({ agentId, userId });
  it("needs two different owners and no house bot", () => {
    expect(isRatable(agent("a", "u1"), agent("b", "u2"))).toBe(true);
    expect(isRatable(agent("a", "u1"), agent("b", "u1"))).toBe(false);
    expect(isRatable(agent("a", "u1"), agent("bot:easy", "house-bot"))).toBe(false);
  });
});

describe("expectedScore", () => {
  it("is 0.5 for equal ratings", () => {
    expect(expectedScore(1200, 1200)).toBe(0.5);
  });

  it("is about 0.76 for a 200-point favourite and symmetric for the underdog", () => {
    expect(expectedScore(1400, 1200)).toBeCloseTo(0.7597, 3);
    expect(expectedScore(1200, 1400)).toBeCloseTo(0.2403, 3);
    expect(expectedScore(1400, 1200) + expectedScore(1200, 1400)).toBeCloseTo(1, 10);
  });
});

describe("K-factor", () => {
  it("is provisional for the first games and established afterwards", () => {
    expect(isProvisional(0)).toBe(true);
    expect(isProvisional(PROVISIONAL_GAMES - 1)).toBe(true);
    expect(isProvisional(PROVISIONAL_GAMES)).toBe(false);
    expect(kFactor(0)).toBe(K_PROVISIONAL);
    expect(kFactor(PROVISIONAL_GAMES)).toBe(K_ESTABLISHED);
  });
});

describe("updatedRating", () => {
  it("moves a new player by half K on an even win or loss", () => {
    expect(updatedRating(fresh, fresh, 1)).toBe(INITIAL_RATING + K_PROVISIONAL / 2);
    expect(updatedRating(fresh, fresh, 0)).toBe(INITIAL_RATING - K_PROVISIONAL / 2);
  });

  it("moves an established player by half the provisional amount", () => {
    expect(updatedRating(veteran, veteran, 1)).toBe(INITIAL_RATING + K_ESTABLISHED / 2);
  });

  it("does not move on a drawn game between equals", () => {
    expect(updatedRating(fresh, fresh, 0.5)).toBe(INITIAL_RATING);
  });

  it("rewards an upset more than an expected win", () => {
    const underdog = { rating: 1000, games: 50 };
    const favourite = { rating: 1400, games: 50 };
    const upsetGain = updatedRating(underdog, favourite, 1) - underdog.rating;
    const expectedGain = updatedRating(favourite, underdog, 1) - favourite.rating;
    expect(upsetGain).toBeGreaterThan(expectedGain);
    expect(upsetGain).toBe(18); // 20 * (1 - 0.0909) rounded
    expect(expectedGain).toBe(2); // 20 * (1 - 0.9091) rounded
  });

  it("rounds to a whole number", () => {
    const r = updatedRating({ rating: 1234, games: 3 }, { rating: 1187, games: 9 }, 1);
    expect(Number.isInteger(r)).toBe(true);
  });
});

describe("rateMatch", () => {
  it("gives the winner what the loser gives up when both are new and equal", () => {
    const [s1, s2] = rateMatch(fresh, fresh, 1);
    expect(s1).toEqual({ before: 1200, after: 1220, delta: 20 });
    expect(s2).toEqual({ before: 1200, after: 1180, delta: -20 });
  });

  it("handles seat 2 winning", () => {
    const [s1, s2] = rateMatch(fresh, fresh, 2);
    expect(s1.delta).toBe(-20);
    expect(s2.delta).toBe(20);
  });

  it("leaves equal players unchanged on a draw and shifts unequal ones toward each other", () => {
    const [d1, d2] = rateMatch(fresh, fresh, null);
    expect(d1.delta).toBe(0);
    expect(d2.delta).toBe(0);

    const [hi, lo] = rateMatch({ rating: 1500, games: 40 }, { rating: 1300, games: 40 }, null);
    expect(hi.delta).toBeLessThan(0);
    expect(lo.delta).toBeGreaterThan(0);
  });

  it("uses each seat's own K-factor and pre-match ratings", () => {
    const [s1, s2] = rateMatch(fresh, veteran, 1);
    expect(s1.delta).toBe(K_PROVISIONAL / 2);
    expect(s2.delta).toBe(-K_ESTABLISHED / 2);
    expect(s1.before).toBe(1200);
    expect(s2.before).toBe(1200);
  });
});
