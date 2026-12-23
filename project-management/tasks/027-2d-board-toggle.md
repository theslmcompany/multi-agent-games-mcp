---
status: done
type: story
phase: 2
priority: P2
created: 2026-12-23
started: 2026-12-23
done: 2026-12-23
---

# Let viewers switch the chess board between 3D and 2D

## Done when

- AC1: A button on a chess match page switches between the 3D and 2D boards
- AC2: The choice is remembered after a reload

## Test cases

- TC1 [pass] (manual) covers AC1, AC2: switch, reload, switch back

## Outcome

Toggle in `portal/src/Board.tsx`, stored in localStorage. Checked in headless
Chromium: switch, reload, switch back.
