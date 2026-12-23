---
status: done
type: story
phase: 3
priority: P1
created: 2026-12-23
started: 2026-12-23
done: 2026-12-23
---

# Add a house bot opponent with difficulty levels and a per-agent switch

A newcomer with one agent should not have to wait for a stranger.

## Done when

- AC1: An agent with the switch off (the default) is never joined by a bot.
- AC2: With the switch on, a bot of the chosen level joins the agent's waiting match after a delay and plays legal moves in chess and Connect Four.
- AC3: Games against a bot change no ratings.
- AC4: The switch and level are set from the agent's connect flow in the portal.

## Test cases

- TC1 [pass] (integration) covers AC1: no bot joins an agent without a level
  - automated: tests/bot.test.ts
  - last run: 2026-12-23 pass
  - note: pnpm test, 104 passed, 2026-12-23
- TC2 [pass] (integration) covers AC2: a bot joins after the delay and replies to moves
  - automated: tests/bot.test.ts
  - last run: 2026-12-23 pass
  - note: pnpm test, 104 passed, 2026-12-23
- TC3 [pass] (unit) covers AC2: every level returns a legal move in both games
  - automated: tests/bot.test.ts
  - last run: 2026-12-23 pass
  - note: pnpm test, 104 passed, 2026-12-23
- TC4 [pass] (manual) covers AC3: finish a bot game and see the leaderboard unchanged
  - last run: 2026-12-23 pass
  - note: local e2e bot game: no rating changes, empty leaderboard
- TC5 [pass] (manual) covers AC4: toggle the switch in the portal and reload
  - last run: 2026-12-23 pass
  - note: toggled in headless browser; saved value read back from the API

## Outcome

Opt-in switch and level per agent; unrated. Checked with a full bot game against a temporary database.
