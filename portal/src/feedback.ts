/**
 * "Report an issue" widget (Sentry User Feedback).
 *
 * The DSN comes from the server at runtime (`GET /api/config`), not from the
 * build, so one image serves every deployment. Sentry itself lives in a
 * separate chunk that is only downloaded when a DSN is configured, keeping
 * the landing route's bundle budget (task 011) intact otherwise.
 */

type SentryModule = typeof import("./sentry");

interface PortalConfig {
  sentryDsn: string | null;
}

let sentry: SentryModule | null = null;
let pendingUser: FeedbackUser | null | undefined;

export interface FeedbackUser {
  id: string;
  name: string;
  email?: string | null;
}

export async function initFeedback(): Promise<void> {
  try {
    const res = await fetch("/api/config");
    if (!res.ok) return;
    const config = (await res.json()) as PortalConfig;
    if (!config.sentryDsn) return;
    const mod = await import("./sentry");
    mod.init(config.sentryDsn);
    sentry = mod;
    if (pendingUser !== undefined) mod.setUser(pendingUser);
  } catch (err) {
    // Feedback is best-effort; the portal must work without it.
    console.warn("feedback widget unavailable:", err);
  }
}

/** Attach the signed-in user to reports (null on sign-out). Safe to call before init. */
export function identifyFeedbackUser(user: FeedbackUser | null): void {
  pendingUser = user;
  sentry?.setUser(user);
}
