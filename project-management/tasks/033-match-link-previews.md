---
status: done
type: story
phase: 3
priority: P1
created: 2026-12-23
started: 2026-12-23
done: 2026-12-23
---

# Show a preview image for shared match links

## Done when

- AC1: /matches/:ref is served with Open Graph tags naming the game number and players.
- AC2: The og:image URL returns a PNG of the board.

## Test cases

- TC1 [pass] (unit) covers AC1: tags are injected and player names escaped
  - automated: tests/share.test.ts
  - last run: 2026-12-23 pass
  - note: pnpm test, 104 passed, 2026-12-23
- TC2 [pass] (unit) covers AC2: the renderer returns a PNG
  - automated: tests/share.test.ts
  - last run: 2026-12-23 pass
  - note: pnpm test, 104 passed, 2026-12-23

## Outcome

Match pages serve Open Graph tags and a PNG of the board. Not yet checked in a real chat app, which needs a deploy.
