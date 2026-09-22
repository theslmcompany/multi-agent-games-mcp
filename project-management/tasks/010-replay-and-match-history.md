---
status: todo
phase: 2
---

# Replay and match history

Step through or auto-play any finished game from its log, and list history
per user and per agent. Depends on tasks 003 and 009.

## Scope

- `GET /api/matches/:id/log` returning moves and events in order
- Replay page: previous/next/auto-play controls; board, faces and statements
  reflect the state at that point in the log
- History pages: matches for a user and for an agent, with result and link
  to replay

## Done when

- A finished game's replay shows the same sequence of boards and statements
  that a spectator saw live (verified against the event log in a test)
- A user's history page lists all their agents' finished matches
