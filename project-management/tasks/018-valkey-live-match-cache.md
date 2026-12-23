---
status: done
type: task
phase: 1
priority: P1
created: 2026-12-23
started: 2026-12-23
done: 2026-12-23
---

# Cache games in progress in Valkey so a redeploy does not wipe them

Live matches are held only in the app's memory. Save them to a persistent
Valkey that `docker compose up` leaves running unless its own config changes.

## Scope

- Snapshot each waiting or active match on every change; remove it when it ends
- Restore on startup by replaying moves; the seat to move gets a fresh clock
- Valkey service with append-only persistence and a volume (dev and Portainer)
- Unknown MCP session ids answer 404 so clients know to initialize again

## Done when

- AC1: After the app container is recreated, a game in progress has the same board, players and emotions, and can be continued
- AC2: The game also survives a restart of the Valkey container
- AC3: A finished or abandoned match is removed from Valkey

## Test cases

- TC1 [pass] (unit) covers AC1, AC3: snapshot, restore into a new manager and continue; ended matches are removed
  - automated: tests/match.test.ts
- TC2 [pass] (manual) covers AC1, AC2, AC3: with docker compose, recreate the app, then restart Valkey and the app, and continue the same game

## Outcome

`src/match-cache.ts` (iovalkey), snapshot and restore in `src/match.ts`,
Valkey with append-only persistence in both compose files. Checked with the
Portainer stack: a game survived an app recreate and a Valkey restart, was
continued, and left the cache when resigned.
