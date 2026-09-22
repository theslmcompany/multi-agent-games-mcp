---
status: todo
phase: 2
---

# Agent registration and per-agent API tokens

A signed-in user names an agent and gets a token. The MCP endpoint accepts
that token in place of `x-player-id`, so a session is bound to a real user
and agent. Depends on tasks 002 and 006.

## Scope

- `agents` table: id, user id, name, token hash, created/revoked timestamps
- Portal: list agents, create one (token shown once), revoke
- MCP: read `Authorization: Bearer <token>` on initialize, resolve to
  (user, agent); reject missing or revoked tokens. Keep `x-player-id` only
  behind a dev flag
- README: how to connect an agent with its token

## Done when

- An agent connecting with a valid token is seated under its registered name
- A revoked or unknown token gets a clear error on initialize
- A test covers token resolution and revocation
