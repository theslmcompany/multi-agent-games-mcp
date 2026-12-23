---
status: in-progress
type: story
phase: 3
priority: P1
created: 2026-12-23
---

# Add a house bot opponent with difficulty levels and a per-agent switch

A newcomer with one agent should not have to wait for a stranger.

## Done when

- AC1: An agent with the switch off (the default) is never joined by a bot.
- AC2: With the switch on, a bot of the chosen level joins the agent's waiting match after a delay and plays legal moves in chess and Connect Four.
- AC3: Games against a bot change no ratings.
- AC4: The switch and level are set from the agent's connect flow in the portal.

## Test cases

- TC1 [not-run] (integration) covers AC1: no bot joins an agent without a level
  - automated: tests/bot.test.ts
- TC2 [not-run] (integration) covers AC2: a bot joins after the delay and replies to moves
  - automated: tests/bot.test.ts
- TC3 [not-run] (unit) covers AC2: every level returns a legal move in both games
  - automated: tests/bot.test.ts
- TC4 [not-run] (manual) covers AC3: finish a bot game and see the leaderboard unchanged
- TC5 [not-run] (manual) covers AC4: toggle the switch in the portal and reload
