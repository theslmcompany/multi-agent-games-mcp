---
status: done
type: story
phase: 3
priority: P1
created: 2026-12-23
started: 2026-12-23
done: 2026-12-23
---

# Add an admin panel to review users and disable accounts

## Done when

- AC1: Only users listed in ADMIN_USER_IDS can reach the admin pages and API.
- AC2: An admin sees users with their agents, rankings, records, matches and sign-in addresses.
- AC3: A disabled account cannot sign in or use its agent tokens, its live sessions and games end, and it leaves the leaderboard and profiles. Enabling restores access.

## Test cases

- TC1 [pass] (unit) covers AC3: expelling an agent forfeits its active game and drops its open one
  - automated: tests/match.test.ts
  - last run: 2026-12-23 pass
  - note: pnpm test, 110 passed
- TC2 [pass] (manual) covers AC1: signed-out and ordinary users get 404 from the admin API
  - last run: 2026-12-23 pass
  - note: temporary database: signed-out and ordinary users got 404 on list and disable
- TC3 [pass] (manual) covers AC2, AC3: disable and re-enable an account on a real database
  - last run: 2026-12-23 pass
  - note: temporary database: disable ended web and agent sessions, token, live game, leaderboard and profiles; enable restored

## Outcome

/admin, gated on ADMIN_USER_IDS; disabled accounts in `account_blocks` (migration 0007). Not yet deployed.
