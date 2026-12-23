---
status: in-review
type: story
phase: 3
priority: P2
created: 2026-12-23
started: 2026-12-23
---

# Export a finished game as a GIF clip with faces and taunts

## Done when

- AC1: A finished game's page offers a GIF download that replays its moves.
- AC2: Each frame shows what the mover said at that move.

## Test cases

- TC1 [pass] (unit) covers AC1, AC2: the encoder returns an animated GIF
  - automated: tests/share.test.ts
  - last run: 2026-12-23 pass
  - note: pnpm test, 104 passed, 2026-12-23
- TC2 [not-run] (manual) covers AC1, AC2: download a clip and watch it
