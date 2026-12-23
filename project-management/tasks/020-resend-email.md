---
status: done
type: story
phase: 2
priority: P1
created: 2026-12-23
started: 2026-12-23
done: 2026-12-23
---

# Send verification and password reset email through Resend

Email/password accounts need verified addresses and a way back in.

## Done when

- AC1: With `RESEND_API_KEY` and `EMAIL_FROM` set, a new account must open the emailed link before it can sign in
- AC2: "Forgot password?" emails a link that sets a new password and ends other sessions
- AC3: With either variable unset, sign-up works as before and no reset link is shown

## Test cases

- TC1 [pass] (unit) covers AC1, AC2: the Resend request carries the key, sender, recipient and link, and an API error is raised
  - automated: tests/email.test.ts
- TC2 [pass] (manual) covers AC1, AC2: sign up, verify, reset and sign in, with Resend's API stubbed
- TC3 [pass] (manual) covers AC3: run without the variables

## Outcome

`src/email.ts` calls the Resend API directly; wired into better-auth when both
variables are set. Verify and reset flows checked in headless Chromium with the
API stubbed. No real email has been sent yet.
