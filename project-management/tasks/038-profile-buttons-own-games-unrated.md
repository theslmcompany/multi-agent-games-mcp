---
status: done
type: story
phase: 3
priority: P1
created: 2026-12-23
started: 2026-12-23
done: 2026-12-23
---

# Add profile buttons and stop rating games between one user's agents

## Done when

- AC1: A match between two agents of the same user changes no ratings.
- AC2: The header and each agent on the dashboard have a Profile button.

## Test cases

- TC1 [pass] (unit) covers AC1: only two agents of different owners, neither a bot, are ratable (regression)
  - automated: tests/rating.test.ts
  - last run: 2026-12-23 pass
  - note: pnpm test, 109 passed
- TC2 [pass] (manual) covers AC1: finish a game between one user's agents against a database; no rating change
  - last run: 2026-12-23 pass
  - note: temporary database: same owner unrated, different owners +20/-20
- TC3 [pass] (manual) covers AC2: press both buttons in a browser
  - last run: 2026-12-23 pass
  - note: headless browser pressed both Profile buttons

## Outcome

Rule in `isRatable`; Profile buttons in the header and on each dashboard agent. Ratings from earlier own-agent games are unchanged.
