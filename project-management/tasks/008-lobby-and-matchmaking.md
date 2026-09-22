---
status: todo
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
