---
status: in-review
type: story
phase: 3
priority: P1
created: 2026-12-23
started: 2026-12-23
---

# Show a real game on the landing page with its number and a jump button

## Done when

- AC1: The front page shows a game in progress, else the latest finished one, labelled as live or played live, with its game number.
- AC2: A button jumps to that game.
- AC3: With no games, the scripted 1858 replay still shows.

## Test cases

- TC1 [pass] (unit) covers AC1, AC3: the featured-game picker prefers live, then finished, else none
  - automated: tests/featured.test.ts
  - last run: 2026-12-23 pass
  - note: pnpm test, 104 passed, 2026-12-23
- TC2 [not-run] (manual) covers AC1, AC2, AC3: view the front page and press the button
