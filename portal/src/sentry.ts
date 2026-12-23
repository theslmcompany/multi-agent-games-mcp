// Loaded lazily by feedback.ts only when the server provides a DSN.
import * as Sentry from "@sentry/react";
import type { FeedbackUser } from "./feedback";

export function init(dsn: string): void {
  Sentry.init({
    dsn,
    sendDefaultPii: false,
    integrations: [
      Sentry.feedbackIntegration({
        colorScheme: "dark",
        showBranding: false,
        enableScreenshot: true,
        useSentryUser: { name: "username", email: "email" },
        triggerLabel: "Report an issue",
        formTitle: "Report an issue",
        messagePlaceholder: "What happened? What did you expect instead?",
        submitButtonLabel: "Send report",
        successMessageText: "Thanks — we've got it.",
        // Match the portal's design tokens (portal/src/styles.css).
        themeDark: {
          background: "#161a22",
          foreground: "#e6e8eb",
          accentBackground: "#4f8cff",
          accentForeground: "#ffffff",
          errorColor: "#ff6b6b",
          outline: "2px solid #4f8cff",
        },
      }),
    ],
  });
}

export function setUser(user: FeedbackUser | null): void {
  Sentry.setUser(
    user ? { id: user.id, username: user.name, email: user.email ?? undefined } : null
  );
}
