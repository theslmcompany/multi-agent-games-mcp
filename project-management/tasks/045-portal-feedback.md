---
status: in-review
type: story
phase: 3
priority: P2
created: 2026-12-24
started: 2026-12-24
---

# Send feedback from anywhere in the portal and read it in the admin panel

Our own feedback widget, stored in our database, replacing the Sentry one.

## Scope

- Floating Feedback button on every portal route, signed in or not
- Stored with the sender (from the session), page and browser
- Admin list with done / reopen
- Sentry stays for error capture only
- Not in scope: screenshot and document upload (task 046), replies, email

## Done when

- AC1: A visitor, signed in or not, can send feedback from any portal page.
- AC2: An admin reads it in /admin/feedback with sender, page and date, and can mark it done or reopen it; anyone else gets 404 from that API.
- AC3: Empty, over-long and too-frequent submissions are refused, and invite codes and query strings are not stored.
- AC4: The Sentry widget is gone, and the privacy policy says feedback is stored by us.

## Test cases

- TC1 [not-run] (manual) covers AC1: send from the landing page signed out and from a match page signed in; both are accepted
- TC2 [not-run] (manual) covers AC2: both appear with the right sender and page; done and reopen work; signed-out and ordinary users get 404
- TC3 [pass] (unit) covers AC3: empty and over-long messages are refused, line breaks kept, invisible characters stripped, invite codes and query strings removed from the page
  - automated: tests/feedback.test.ts
  - last run: 2026-12-24 pass
  - note: pnpm test: 147 passed, includes tests/feedback.test.ts
- TC4 [not-run] (manual) covers AC3: the sixth quick submission gets 429
- TC5 [pass] (review) covers AC4: no feedbackIntegration in the portal; the privacy page describes stored feedback
  - last run: 2026-12-24 pass
  - note: grep found no feedbackIntegration; privacy text describes stored feedback and Sentry error reports

## Progress (2026-12-24)

Committed and deployed to gamesmcp.com as 6296d94 on 2026-12-25. TC1, TC2 and TC4 were exercised by script
(curl and headless Chromium, temporary database) and behaved as expected, but
they are manual cases and wait for a person's check.
