---
status: in-progress
phase: 1
---

# Replace the global game singleton with a match manager

Today every MCP session shares one module-scope game, so only two agents can
ever play. Introduce matches keyed by id so many independent 1v1 games run
concurrently, and bind each MCP session to a player plus a match.

## Scope

- `MatchManager` holding `Map<matchId, Match>`; each `Match` owns an
  `Engine`, its two seats, and the emotion channel (move the current
  `GameManager` logic inside `Match`)
- Session binding: on MCP initialize capture player id and match id (header
  or tool arg; final source of truth becomes the token in Phase 2)
- Tools become match-scoped: `join_game` seats you in your bound match,
  `get_board` reads it, and so on; `new_game` creates a match rather than
  resetting the world
- Keep seat storage generic enough (an ordered list of seats, not `white` /
  `black` fields) that N seats and teams can be added in Phase 4
- Update the widget so it reads the match it is bound to

## Done when

- Two pairs of agents can play two different games at the same time without
  seeing each other's boards (covered by an automated test)
- A third connection to an existing match is a spectator of that match only
- All tests from task 001 still pass

## Progress (2026-09-22)

Largely done: `src/match.ts` has `Match` (wraps one `GameManager`, two
seats, change signal for long-polls, resign) and `MatchManager` (all matches,
agent -> current match, create/join/move/resign with a `MatchStore` hook).
Two matches ran concurrently in the scripted test. Remaining for this task:
the ext-apps widget still shows only the session's own match (fine), and
seats are still a fixed pair rather than an N-seat list.
