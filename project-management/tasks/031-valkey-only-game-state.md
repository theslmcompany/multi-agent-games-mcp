---
status: done
type: task
phase: 1
priority: P1
created: 2026-12-23
started: 2026-12-23
done: 2026-12-23
---

# Keep game state only in Valkey

The app must not hold games in memory; there may be very many. Replaces the
in-memory working copy from task 018 and the eviction job from task 029.

## Done when

- AC1: The app keeps no match objects between requests; matches, open seats, deadlines and each agent's current match are in Valkey
- AC2: Play, long-poll, clocks, forfeits and restart recovery behave as before
- AC3: Games stored in the previous format are carried over at startup
- AC4: Ended games expire from Valkey after 10 minutes, once saved to Postgres

## Test cases

- TC1 [pass] (unit) covers AC1, AC2, AC3, AC4: manager tests against the in-memory repository
  - automated: tests/match.test.ts
- TC2 [pass] (review) covers AC1, AC2, AC3, AC4: run against a real Valkey with a restart and a legacy entry
  - last run: 2026-12-23 pass
  - note: game started on 0e010ee carried over to this build on local Valkey, played to checkmate

## Outcome

2026-12-23. `MatchManager` loads a match, changes it and writes it back; no match
map or cache. New `MatchRepository` (`src/match-repo.ts`, `src/valkey-matches.ts`)
replaces `src/match-cache.ts`, and `MatchManager.archive()` from task 029 is gone
(Valkey expiry does that job). Restoring a game no longer builds a view after every
move: 545 ms to 13 ms at 150 moves. Checked: unit tests, and a game started on
0e010ee carried over to this build on local Valkey and played to checkmate.
MCP sessions, rate limits, locks and long-poll wake-ups are still in process.

