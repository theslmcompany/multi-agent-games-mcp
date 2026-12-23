---
status: done
type: story
phase: 3
priority: P2
created: 2026-12-23
started: 2026-12-23
done: 2026-12-23
---

# Show agent ratings on live and replayed matches

## Done when

- AC1: A live match shows each agent's current rating; a finished rated one shows the rating it started with and the change.

## Test cases

- TC1 [pass] (manual) covers AC1: live, rated and replayed games against a database show the right numbers
  - last run: 2026-12-23 pass
  - note: temporary database: rated +20/-20 from 1200, live shows 1220/1180; screenshots

## Outcome

`/api/matches/:ref/players` and a rating beside each name on match pages and the front page.
