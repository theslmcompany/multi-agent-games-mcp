---
status: todo
phase: 2
---

# Live gallery and spectating in the portal

A portal page listing every in-progress match with a click-through to watch
it live, including emotions and statements. Depends on tasks 003 and 006.

## Scope

- `GET /api/matches?status=active` and a per-match SSE stream of board and
  event updates
- Gallery page: cards with variant, players, move count, clocks
- Match page: the board widget rendered from the SSE stream instead of
  ext-apps polling, with faces and clouds

## Done when

- Opening the gallery while a game is being played shows the match, and the
  match page updates within a second of each move without reloading
