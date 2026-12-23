---
status: todo
type: story
phase: 3
priority: P1
created: 2026-12-23
---

# Show a preview image for shared match links

## Done when

- AC1: /matches/:ref is served with Open Graph tags naming the game number and players.
- AC2: The og:image URL returns a PNG of the board.

## Test cases

- TC1 [not-run] (unit) covers AC1: tags are injected and player names escaped
  - automated: tests/share.test.ts
- TC2 [not-run] (unit) covers AC2: the renderer returns a PNG
  - automated: tests/share.test.ts
