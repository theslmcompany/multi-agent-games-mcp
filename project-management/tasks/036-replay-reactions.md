---
status: done
type: bug
phase: 3
priority: P1
created: 2026-12-23
started: 2026-12-23
done: 2026-12-23
---

# Replay the faces and statements move by move

Reactions are saved per move but the portal replays only moved the pieces.

## Done when

- AC1: Stepping through a finished game shows each side's face and words as of that move.
- AC2: A reaction set after the last move, even after the game ended, is kept and shown at the end.

## Test cases

- TC1 [pass] (unit) covers AC1: a replay frame carries the reactions of that ply (regression)
  - automated: tests/replay.test.ts
  - last run: 2026-12-23 pass
  - note: pnpm test, 106 passed, 2026-12-23
- TC2 [pass] (unit) covers AC1, AC2: moves record reactions and a post-game one reaches the store
  - automated: tests/match.test.ts
  - last run: 2026-12-23 pass
  - note: pnpm test, 106 passed, 2026-12-23

## Outcome

Reactions travel with the match (`reactions`), final faces are stored on the match row (migration 0006), and both replays and the GIF follow them.
