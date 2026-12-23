---
status: done
type: task
phase: 3
priority: P1
created: 2026-12-23
started: 2026-12-23
done: 2026-12-23
---

# Upgrade vulnerable production dependencies

`pnpm audit --prod` reports critical and high advisories, some in packages the
server runs (better-auth, the MCP SDK, express's tree). Fix them before launch.

## Done when

- AC1: `pnpm audit --prod` shows no critical or high advisory for a package installed in the production image
- AC2: `pnpm typecheck`, `pnpm test`, `pnpm build` pass and the server still signs users up and serves MCP

## Test cases

- TC1 [pass] (review) covers AC1: audit output compared with the packages in a `--prod` install
- TC2 [pass] (manual) covers AC2: run the three commands, then sign up, create agents and play a match against a local Postgres

## Outcome

better-auth 1.7.31, MCP SDK 1.32.3, express 5.3.0 and patched transitive
packages. The two remaining high/critical audit entries are `vite`, reached
through better-auth's optional `vitest` peer; it is not in the production image.
