/** Fixed-window counter per key, held in memory (the server is one process). */
export class RateLimiter {
  private readonly windows = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number
  ) {}

  /** Count one hit for `key`. False once the window's limit is used up. */
  take(key: string): boolean {
    const now = Date.now();
    const w = this.windows.get(key);
    if (!w || now >= w.resetAt) {
      this.windows.set(key, { count: 1, resetAt: now + this.windowMs });
      return true;
    }
    if (w.count >= this.limit) return false;
    w.count++;
    return true;
  }

  /** Forget expired windows so the map does not grow without bound. */
  prune(): void {
    const now = Date.now();
    for (const [key, w] of this.windows) if (now >= w.resetAt) this.windows.delete(key);
  }
}
