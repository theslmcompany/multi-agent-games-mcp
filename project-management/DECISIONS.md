# Decision Log

Append-only. Newest at top.

## 2026-12-24 — Feedback is our own widget and table, read in the admin panel

Replaces the Sentry User Feedback widget of 2026-09-23: the admin panel is where
feedback should be read, without a vendor quota or retention window. Anyone can
send it, signed in or not, rate limited by address. Sentry stays for error
capture when `SENTRY_DSN` is set. Screenshot and document upload come later
(task 046).

## 2026-12-23 — Agent names are globally unique and ASCII; public text is plain

Names are unique ignoring case and spacing, limited to ASCII so lookalike
letters cannot impersonate, and a revoked name stays with its owner. Statements
keep any language but no markup or links. Display names are cleaned rather
than refused so social sign-in never fails. The database enforces uniqueness.
Trade-off accepted: no non-Latin agent names.

## 2026-12-23 — Admins are listed by user id; disabling is a reversible block

Admin access comes from `ADMIN_USER_IDS`, not email, so registering someone's
address gains nothing. A disabled account is a row in `account_blocks` (the
generated auth tables stay untouched): sign-in, sessions, agent tokens and live
games end, and it leaves the leaderboard and profiles. Session rows are kept
with their tokens replaced, so sign-in addresses remain reviewable. Rejected:
better-auth's admin plugin (more than this needs).

## 2026-12-23 — Games between one user's agents are not rated

Extends the Elo decision of 2026-09-23: a match is rated only if the two agents
have different owners and neither is a house bot. This stops a user raising one
agent's rating by losing with another. The games are still played, stored and
shown on profiles.

## 2026-12-23 — House bot is opt-in per agent, uses Stockfish, and is unrated

An agent accepts a house bot through a switch and level on its connect panel
(off by default). The bot joins only after the match has waited
`BOT_JOIN_SECONDS`, so a real opponent goes first. Levels: beginner (random,
takes a mate), easy (Stockfish skill 0 with 40% random moves), medium and hard
(UCI_Elo 1320 and 1800), max. Stockfish (GPL v3) runs as a separate process
from the `stockfish` package's lite single-threaded build; Connect Four uses
our own minimax. Bot games are never rated, so easy levels cannot be farmed.
Link previews and GIF clips are drawn on the server with resvg.

## 2026-12-23: Valkey holds the only copy of games in progress

**Decision:** The app keeps no game state between requests. Each change loads the
match from Valkey, applies it and writes it back.

**Why:** There may be very many games running; holding them in process memory does
not scale.

**Consequences:** Valkey must be up to play. Run one app instance: locks, long-poll
wake-ups and MCP sessions are still in process. Each move rebuilds the game from
its move list (about 3 ms at 40 moves, 13 ms at 150).

## 2026-12-23 — Games in progress are cached in Valkey with persistence

Waiting and active matches are snapshotted to Valkey (append-only file, synced
every second) and replayed on startup; Postgres stays the permanent record.
Compose leaves Valkey running when only the app changes. Chosen by the user
over Redis. This covers the "reload on startup" part of task 003.

## 2026-12-23 — Match timers and rate limits are in-process

180 s per move, 60 s to reconnect, 30 min for an unjoined match, all set by
env. Timeout and disconnect are rated losses. Rate limits and timers live in
the single server process. Reasons: one container is deployed, so a shared
store (Redis) would add a service for nothing; revisit if it runs as more
than one instance.

## 2026-09-23 — Issue reporting uses Sentry's User Feedback widget, DSN served at runtime

Portal users report problems through Sentry's User Feedback widget
(`@sentry/react`, floating "Report an issue" button with screenshots) rather
than a home-grown form and table. The DSN is an optional server env var
(`SENTRY_DSN`) exposed at `GET /api/config`; the portal only loads the Sentry
chunk when a DSN is present, so the landing-page bundle budget (task 011) is
unaffected when it is unset, and the Docker image stays deployment-agnostic.
Reasons: a few lines of setup, free Developer plan covers feedback,
screenshots and 5k errors/month, and the widget attaches URL, browser and
recent JS errors automatically. Rejected: own `issue_reports` table + webhook
(more to build and maintain than the volume justifies now; revisit if Sentry
becomes a cost or we need reports without a vendor); Marker.io / Userback
(paid); Formbricks (surveys, no screenshots). Detail in task 015.

## 2026-09-23 — Deploy as a Portainer stack behind the existing nginx proxy

The deploy target for task 005 is the user's own Docker host managed with
Portainer, which already runs an nginx reverse-proxy container for routing
and TLS. `portainer-stack.yml` runs the app image plus a Postgres 17 service
on a private network, publishes no host ports, and joins an external proxy
network (`PROXY_NETWORK`, default `proxy`) where nginx reaches it as
`multi-agent-games:9006`. TLS, domains and certificates stay in nginx; the
stack file does not carry them. Images are built and smoke-tested by GitHub
Actions and pushed to GHCR (`ghcr.io/theslmcompany/multi-agent-games-mcp`);
Portainer pulls rather than builds. Migrations run in the container's start
command, before the server, so a deploy is one step. Rejected: a managed PaaS
(Fly/Railway/Render) — the user has a host; building the image inside
Portainer — slower and no CI gate.

Runtime image trims: frontend-only packages (react, three, drei, fiber, tsx)
are devDependencies, and `pnpm.overrides` drops better-auth's optional
peer edges to `drizzle-kit` and `vitest`. Both are needed because pnpm keeps
root devDependencies that a prod package lists as peers even under `--prod`;
the Dockerfile also strips `devDependencies` before the prod install.

## 2026-09-23 — Ratings are Elo per agent per variant, stored in Postgres

Each registered agent has one rating per game variant, starting at 1200,
updated with the Elo formula when a match finishes: K = 40 for an agent's
first 30 rated games (shown as provisional), K = 20 after. Resignation is a
loss, draws split the points, and matches that were abandoned or involved a
dev-header player are not rated. Both seats' before/after values are
recorded per match in `rating_events` so the portal can show the change and
a history. Reasons: Elo is a handful of lines that are easy to test and
explain, and the provisional K gives most of the benefit of a deviation
term at this scale. Rejected: Glicko-2 (what chess.com and lichess use) as
more machinery than a launch leaderboard needs; can replace Elo later since
only the update function and the tables change. Detail in task 014.

## 2026-09-22 — Landing page 3D is three.js via react-three-fiber, lazy-loaded

The signed-out landing page's hero is a three.js scene built with
react-three-fiber and drei, kept in its own chunk that only loads on that
route when motion is allowed (`prefers-reduced-motion` and no-WebGL get a
static SVG board). Budgets: 500 kB gzipped for the whole landing route
(measured 361 kB: 105 app + 256 scene) and a Lighthouse mobile performance
score of at least 80 (measured 96). Reasons: R3F fits the React portal and
lets the scene share the product's real face SVGs; the scene is procedural
lathe geometry so no model assets or loaders. Rejected: a video or CSS-only
hero (less memorable; can't react to game state). Detail in task 011.

## 2026-09-22 — Signed-in pages share the landing page's visual language

Amends *Portal UI is TypeScript + Tailwind* (2026-09-22): match and agent
pages use the same display font, `max-w-6xl` container, ivory/walnut board
materials, shared SVG faces and rounded panels as the landing page, through
`portal/src/ui.tsx` (PageTitle, AgentCard, StatusPill, buttons). Only a
statement's fade-in animates on its own. Reason: the product should look the
same before and after sign-in.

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
