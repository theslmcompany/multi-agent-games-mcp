---
status: done
type: task
phase: 1
priority: P2
created: 2026-12-23
started: 2026-12-23
done: 2026-12-23
---

# Move finished games out of memory on a schedule

## Done when

- AC1: A finished match leaves memory 10 minutes after it ends, only once it is saved; it then opens from the database
- AC2: A match whose save failed stays and is saved on a later run

## Test cases

- TC1 [pass] (unit) covers AC1, AC2: retention, failed save then retry, live matches untouched
  - automated: tests/match.test.ts

## Outcome

`MatchManager.archive()` runs every minute. Unit tested; not observed against a
running server.
