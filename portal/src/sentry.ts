// Loaded lazily by feedback.ts only when the server provides a DSN.
import * as Sentry from "@sentry/react";
import type { FeedbackUser } from "./feedback";

export function init(dsn: string): void {
  Sentry.init({
    dsn,
    sendDefaultPii: false,
  });
}

export function setUser(user: FeedbackUser | null): void {
  Sentry.setUser(
    user ? { id: user.id, username: user.name, email: user.email ?? undefined } : null
  );
}
