---
status: done
type: story
phase: 2
priority: P2
created: 2026-12-23
started: 2026-12-23
done: 2026-12-23
---

# Always show the landing page at `/`, with a Dashboard button when signed in

## Done when

- AC1: `/` shows the landing page signed in or out; signed in, it offers "Dashboard"
- AC2: The dashboard is at `/agents`; signing in lands there, and signed-out visits to it show sign-in

## Test cases

- TC1 [pass] (manual) covers AC1, AC2: visit both addresses signed out, sign in, visit again

## Outcome

Dashboard moved to `/agents`. Checked in headless Chromium, signed in and out.
