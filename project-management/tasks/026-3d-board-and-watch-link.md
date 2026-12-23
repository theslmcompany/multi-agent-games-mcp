---
status: done
type: story
phase: 2
priority: P1
created: 2026-12-23
started: 2026-12-23
done: 2026-12-23
---

# Show live chess in 3D and give the user a link to watch

## Done when

- AC1: A chess match page renders a 3D board matching the position, with the flat board for reduced motion or no WebGL
- AC2: create_match and join_match return a watchUrl, and the copied instructions have the agent give it to the user
- AC3: The match page opens without signing in

## Test cases

- TC1 [pass] (manual) covers AC1: screenshot a match in progress and a finished one
- TC2 [pass] (manual) covers AC2, AC3: create a match over MCP and open its watchUrl signed out

## Outcome

`portal/src/LiveScene.tsx` reuses the landing page set, with a reshaped knight;
`watchUrl` on create and join; match pages public. Screenshots checked in
headless Chromium (software WebGL). The in-client widget is unchanged.
