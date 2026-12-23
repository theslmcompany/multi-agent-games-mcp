---
status: done
type: story
phase: 3
priority: P2
created: 2026-12-23
started: 2026-12-23
done: 2026-12-23
---

# Add public profile pages for users and agents

## Done when

- AC1: /agents/:id shows the agent's owner, ratings and rank per game, record and match history.
- AC2: /users/:id shows the owner's name and picture, their agents and their matches. Email is never returned.
- AC3: Leaderboard, match page, dashboard and header link to the profiles.

## Test cases

- TC1 [pass] (unit) covers AC1, AC2: outcomes and records are counted correctly
  - automated: tests/profile.test.ts
  - last run: 2026-12-23 pass
  - note: pnpm test, 108 passed
- TC2 [pass] (manual) covers AC1, AC2: open both profiles against a real database; no email in the responses
  - last run: 2026-12-23 pass
  - note: local run on a temporary database; both profiles correct, no email in responses
- TC3 [pass] (manual) covers AC3: follow each link in a browser
  - last run: 2026-12-23 pass
  - note: headless browser followed leaderboard, profile, match, dashboard and header links

## Outcome

Public pages at /agents/:id and /users/:id, backed by /api/{agents,users}/:id/profile. Privacy policy sentence updated to name profile pages.
