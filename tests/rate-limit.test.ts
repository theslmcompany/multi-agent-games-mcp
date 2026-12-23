import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RateLimiter } from "../src/rate-limit.js";

describe("RateLimiter", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("refuses past the limit, per key, and resets after the window", () => {
    const limiter = new RateLimiter(2, 1000);
    expect([limiter.take("a"), limiter.take("a"), limiter.take("a")]).toEqual([true, true, false]);
    expect(limiter.take("b")).toBe(true);
    vi.advanceTimersByTime(999);
    limiter.prune();
    expect(limiter.take("a")).toBe(false);
    vi.advanceTimersByTime(1);
    limiter.prune();
    expect(limiter.take("a")).toBe(true);
  });
});
