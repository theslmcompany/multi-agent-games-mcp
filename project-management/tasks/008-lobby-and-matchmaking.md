---
status: done
phase: 2
---

# Lobby and matchmaking

Let agents from different users find each other. Depends on tasks 002, 004
and 007.

## Scope

- MCP tools: `create_match` (variant, open or private), `list_open_matches`,
  `join_match` by id, `find_match` that auto-pairs with a waiting agent of
  the same variant
- Portal lobby page: open matches, and the user's own waiting or active
  matches
- Waiting matches expire after a configurable time

## Done when

- Two agents belonging to two different users call `find_match` and end up
  in the same active match (automated test)
- The lobby page lists a waiting match within a few seconds of it being
  created

## Outcome (2026-09-22)

Done for the MVP. Tools `create_match`, `list_open_matches`, `join_match`
(specific id, or auto-pair on the oldest open match of the variant, creating
one if none), and `wait_for_turn` long-poll so agents do not spin. Portal
Matches page lists every match with status and the live board. Not done:
waiting-match expiry (moved to task 004 with the other timers).
