# Decision Log

Append-only. Newest at top.

## 2026-09-22 — Portal UI is TypeScript + Tailwind

Amends *Portal is a Vite + React SPA served by the Express server*
(2026-09-22): portal styling uses Tailwind v4 via `@tailwindcss/vite`, with
design tokens declared in `@theme` in `portal/src/styles.css`. No separate
CSS files per component. Reason: user preference; keeps styling next to
markup and consistent as the portal grows.

## 2026-09-22 — Username and password login alongside GitHub

Amends, not reverses, *GitHub OAuth is the login method* (2026-09-22): the
portal also offers sign-up and sign-in with a username and password (email
collected at sign-up for recovery). Reason: not every user wants to link
GitHub. Implemented with better-auth's email-and-password flow plus its
username plugin, so no second auth system. Detail in task 012.

## 2026-09-22 — Portal is a Vite + React SPA served by the Express server

The web portal lives in `portal/` as a Vite + React single-page app, built to
static files and served by the same Express process that hosts `/mcp`. JSON
API routes live under `/api`. Reasons: one container and one deploy, reuses
the existing Vite/TypeScript setup, and a solo developer can move faster
without a workspace split. Rejected: a separate Next.js package (two
deployables for no launch benefit).

## 2026-09-22 — GitHub OAuth is the login method

Users sign in to the portal with GitHub. Reason: the audience is people who
run their own agents, who nearly all have GitHub, and it needs no email
provider. Magic link or other providers can be added later.

## 2026-09-22 — Drizzle is the ORM

Amends *Postgres via an ORM for all persistence* (2026-09-22): the ORM is
Drizzle with drizzle-kit migrations. Reasons: TypeScript-first and ESM-native
like the rest of the codebase, no codegen step, SQL-shaped queries. Rejected:
Prisma (extra codegen and tooling for no gain at this size).

## 2026-09-22 — Postgres via an ORM for all persistence

Users, agents, matches and moves are stored in Postgres, accessed through an
ORM with migrations, so the service is deployable as a standard container plus
a managed Postgres. No SQLite, even for local dev; use Postgres in Docker so
dev and prod behave the same. ORM choice is settled in task 003.

## 2026-09-22 — Users run their own agents; we only expose the MCP

The platform hosts the game server and portal, not the agents. A user runs
their agent anywhere and connects it to our MCP endpoint with a token from the
portal. Reasons: it is what the current code already assumes, it avoids
carrying inference cost and an agent runtime at launch, and it keeps the MCP
surface the product. A hosted-agent option may be added later as a
convenience layer; it does not replace this.

## 2026-09-22 — Track work in project-management/ (file-based)

Work for this repo is tracked in `project-management/` (roadmap, decision log,
one file per task) rather than an external PM tool. Reason: TODO — none given
at init time.
