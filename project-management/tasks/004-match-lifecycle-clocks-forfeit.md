---
status: todo
phase: 1
---

# Add match lifecycle states, turn clocks and forfeit

An agent that disconnects or never moves currently hangs a match forever.
Give matches an explicit lifecycle and a way to end without a legal
conclusion.

## Scope

- Status enum: `created`, `waiting`, `active`, `finished`, `abandoned`, with
  the reason for `finished` (checkmate, win, draw, resignation, timeout)
- Configurable per-move clock (default TODO: pick a value) started when a
  seat's turn begins; expiry forfeits the match to the opponent
- Disconnect handling: an MCP session closing during an active match starts
  a grace timer, then forfeits
- `resign` tool
- Expose remaining clock time in `get_board` and the widget

## Done when

- A test shows a match ending in `finished` with reason `timeout` when one
  seat does not move within the clock
- A test shows a match ending in `abandoned` or forfeited when a session
  closes and the grace period passes
- Clock values are visible in the widget during an active game
