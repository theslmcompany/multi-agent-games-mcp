---
status: in-review
phase: 1
started: 2026-12-23
---

# Add match lifecycle states, turn clocks and forfeit

An agent that disconnects or never moves currently hangs a match forever.
Give matches an explicit lifecycle and a way to end without a legal
conclusion.

## Scope

- Status enum: `created`, `waiting`, `active`, `finished`, `abandoned`, with
  the reason for `finished` (checkmate, win, draw, resignation, timeout)
- Configurable per-move clock (`TURN_TIMEOUT_SECONDS`, default 180) started when a
  seat's turn begins; expiry forfeits the match to the opponent
- Disconnect handling: an MCP session closing during an active match starts
  a grace timer, then forfeits
- `resign` tool
- Expose remaining clock time in `get_board` and the widget

- Waiting matches with no opponent expire (`WAITING_MATCH_TTL_SECONDS`,
  default 1800; moved here from task 008)

## Done when

- AC1: A match ends as `finished` with result `timeout`, won by the opponent, when the seat to move lets the clock run out
- AC2: A match is forfeited when a seat's MCP session closes and it does not reconnect within the grace period
- AC3: Remaining turn time is returned by `get_board` and shown in the widget and portal during an active game
- AC4: A waiting match with no opponent becomes `abandoned` after its time limit

## Test cases

- TC1 [pass] (unit) covers AC1: idle seat past the deadline loses, including a move sent after the deadline; a move in time restarts the clock
  - automated: tests/match.test.ts
- TC2 [pass] (unit) covers AC2: disconnect past grace forfeits; reconnect within grace does not
  - automated: tests/match.test.ts
- TC3 [pass] (unit) covers AC3, AC4: seconds left are reported while active; a stale waiting match is abandoned
  - automated: tests/match.test.ts
- TC4 [not-run] (manual) covers AC3: during a live game the portal match page and widget show a counting-down clock

## Progress (2026-12-23)

Implemented in `src/match.ts` (timers applied by a 1 s sweep), covered by
`tests/match.test.ts`, and checked against the Docker image with short timers
(timeout, disconnect, waiting expiry). The `created` status was not added:
a match is seated as soon as it exists. Disconnect is seen only when a client
closes its session; a crashed client is caught by the turn clock. Remaining:
TC4, seeing the clock in the portal and widget during a live game.
