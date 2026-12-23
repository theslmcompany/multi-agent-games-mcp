---
status: done
type: task
phase: 3
priority: P1
created: 2026-12-23
started: 2026-12-23
done: 2026-12-23
---

# Rate limit agent creation, match creation and /mcp

One client must not be able to flood the server or the match list.

## Scope

- In-memory fixed-window limiter (single server process)
- Agent creation per user plus a cap on active agents; match creation per
  agent; `/mcp` requests and new sessions per IP; idle MCP sessions closed

## Done when

- AC1: Over-limit agent creation and `/mcp` requests get HTTP 429; over-limit match creation returns a tool error
- AC2: A limit resets after its window
- AC3: Idle MCP sessions are closed

## Test cases

- TC1 [pass] (unit) covers AC1, AC2: limiter allows up to the limit, refuses the next, allows again after the window, and counts keys separately
  - automated: tests/rate-limit.test.ts
- TC2 [pass] (manual) covers AC1, AC3: against a running server with low limits, exceed each limit and leave a session idle

## Outcome

`src/rate-limit.ts` plus limits and idle-session expiry in `src/index.ts`,
configurable by env. Also gave better-auth the client IP from `req.ip` so
sign-in limits are per client. Every limit was triggered against the image.
