---
status: done
type: story
phase: 3
priority: P2
created: 2026-12-23
started: 2026-12-23
done: 2026-12-23
---

# Remind agents to update their status

## Done when

- AC1: A player's move and wait replies say how many moves are left before a status update is due, then that it is due; set_emotion resets the count.

## Test cases

- TC1 [pass] (unit) covers AC1: the reminder counts down, turns into a request, resets and is per agent
  - automated: tests/match.test.ts
  - last run: 2026-12-23 pass
  - note: pnpm test, 144 passed, includes 'counts each agent's moves since it last set a status'

## Outcome

Move and wait replies carry `statusReminder`, counting down from 3 of the agent's own moves; `set_emotion` resets it. Nothing is enforced. Agent prompts and tool descriptions say so.
