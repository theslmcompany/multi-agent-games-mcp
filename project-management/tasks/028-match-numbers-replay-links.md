---
status: done
type: story
phase: 2
priority: P1
created: 2026-12-23
started: 2026-12-23
done: 2026-12-23
---

# Number matches, replay them from a shareable link, and link them from agents

Covers the replay part of task 010 (emotions and statements are not logged yet).

## Done when

- AC1: Every match has a sequential number, shown in the portal; `/matches/<number>` opens it
- AC2: A finished match can be stepped through or auto-played, and still opens after a restart
- AC3: Each agent in the Agents tab links to its latest match
- AC4: The chess board is 3D unless the viewer chose 2D

## Test cases

- TC1 [pass] (unit) covers AC2: the position at any ply is derived from the move list
  - automated: tests/replay.test.ts
- TC2 [pass] (manual) covers AC1, AC2, AC3, AC4: play a game, restart the server, open it by number signed out, replay it, and follow the agent's link

## Outcome

Migration `0004` numbers existing matches by creation date. Finished matches are
rebuilt from Postgres (`src/match-history.ts`); the replay runs in the browser
(`portal/src/replay.ts`). Checked across a server restart. Emotions and
statements are not stored, so replays show moves only.
