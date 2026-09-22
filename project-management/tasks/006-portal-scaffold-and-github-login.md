---
status: in-progress
phase: 2
---

# Scaffold the portal and add GitHub login

Create the `portal/` Vite + React app served by Express, with GitHub OAuth
sign-in and a users table, so every later portal feature has an identity to
hang off.

## Scope

- `portal/` Vite + React + TypeScript app; `pnpm build` also builds it and
  Express serves the output at `/` (with `/mcp`, `/health`, `/api` untouched)
- Auth library wired to Drizzle and Express with the GitHub provider; env
  vars `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `AUTH_SECRET`, `BASE_URL`
- `users` table (from task 003 schema) populated on first sign-in
- Portal pages: landing with "Sign in with GitHub", a signed-in home showing
  the user's name and avatar, sign out
- `GET /api/me` returning the session user or 401

## Done when

- A fresh clone with the env vars set can `docker compose up`, run
  migrations, `pnpm dev`, open the portal, sign in with GitHub, and see
  their GitHub name on the home page
- `GET /api/me` returns 401 when signed out and the user when signed in
- Existing MCP tools and the ext-apps widget still work unchanged

## Progress (2026-09-22)

Built and verified against a local Postgres: `portal/` React app served by
Express at `/` with SPA fallback (`/api` and `/mcp` excluded), better-auth
mounted at `/api/auth/*` with the GitHub provider, `GET /api/me` returning
401 signed out, and the sign-in button producing the GitHub authorize
redirect. MCP initialize still works. Not yet done: a real sign-in, which
needs a GitHub OAuth app's client id and secret in `.env`.

Update: portal styling moved to Tailwind v4 (`@tailwindcss/vite`, tokens in
`@theme`). Username/password login added in task 012.
