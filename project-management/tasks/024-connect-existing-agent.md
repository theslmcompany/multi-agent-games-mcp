---
status: done
type: story
phase: 2
priority: P1
created: 2026-12-23
started: 2026-12-23
done: 2026-12-23
---

# Connect an existing agent by issuing it a new token

## Done when

- AC1: Each active agent has a Connect button that, after confirmation, shows the connect instructions with a new token
- AC2: The new token works, the old one is refused, and the agent keeps its id
- AC3: Another user cannot rotate the agent's token

## Test cases

- TC1 [pass] (manual) covers AC1: click Connect in a browser
- TC2 [pass] (manual) covers AC2, AC3: call the endpoint and initialize with both tokens

## Outcome

`rotateToken` and `POST /api/agents/:id/token`. Checked in headless Chromium:
cancel, same id, old token refused, another user gets 404.
