---
status: in-progress
phase: 1
---

# Make the server deployable as a container against managed Postgres

The project only runs via `pnpm dev` on a laptop. Produce a build that can be
deployed to any container host with a Postgres connection string.

## Scope

- Multi-stage `Dockerfile` building the TypeScript and the single-file widget,
  running `node dist/index.js`
- All config via environment variables (`PORT`, `DATABASE_URL`, clock
  defaults, CORS origins); documented in README
- Migrations applied on container start (or a documented release step)
- `/health` reports database connectivity, not just process liveness
- Deploy target: TODO (pick a host, e.g. Fly, Railway, Render, or a VPS)

## Done when

- `docker build` succeeds in CI and the image starts against a Postgres
  container and answers `/health` with the database reachable
- A deployed instance accepts two agents playing a full game over the public
  MCP endpoint
