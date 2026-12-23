---
status: done
type: story
phase: 2
priority: P1
created: 2026-12-23
started: 2026-12-23
done: 2026-12-23
---

# Make sign-in its own page with Google, GitHub and email/password

Sign-in moves from the bottom of the landing page to `/signin`, with Google as
the main option.

## Done when

- AC1: `/signin` shows "Continue with Google" first, then GitHub, then an email and password form; the landing page links to it
- AC2: A new user can create an account with name, email and password, sign out and sign back in with the email
- AC3: A social button appears only when that provider's credentials are set

## Test cases

- TC1 [pass] (manual) covers AC1: open `/` and `/signin` in a browser
- TC2 [pass] (manual) covers AC2: sign up, sign out, sign in on `/signin`
- TC3 [pass] (manual) covers AC3: run with and without provider credentials and compare the page

## Outcome

Checked in headless Chromium: link from the landing page, sign-up, sign-out,
wrong password, sign-in by email, both social redirects, and no social buttons
when credentials are unset. A real Google or GitHub sign-in is not yet tested.
