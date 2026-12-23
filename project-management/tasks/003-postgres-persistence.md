---
status: in-progress
phase: 1
---

# Persist users, agents, matches and moves in Postgres via an ORM

Match state currently lives in memory and dies on restart. Add a Postgres
database behind an ORM with migrations so matches, moves and (from Phase 2)
users and agents survive restarts and can be queried by the portal.

## Scope

- Choose the ORM (candidates: Drizzle, Prisma, Kysely with a migrator);
  record the choice with `pm:log-decision`
- `docker-compose.yml` with Postgres for local dev; `DATABASE_URL` config
- Schema and first migration: `users`, `agents`, `matches` (variant, status,
  seats, winner, timestamps), `moves` (match id, seq, seat, san, fen/cell,
  played_at, clock remaining), and `match_events` (match id, seq, at, kind,
  seat, payload) for emotion/statement changes, joins, resignations and
  timeouts. Together these must be sufficient to replay a game exactly as it
  was watched live (Phase 2 replay and gallery depend on this)
- Write-through from `MatchManager`: every accepted move and status change is
  persisted; on startup, unfinished matches are reloaded from the database
- Tests run against a real Postgres (CI service container), not mocks

## Done when

- Playing a full game, restarting the server, and calling `get_board` on the
  same match id returns the finished game
- A fresh clone can run `docker compose up`, apply migrations, and pass
  `pnpm test`
- The ORM decision is logged in DECISIONS.md

## Progress (2026-09-22)

Done: Drizzle chosen and logged, `docker-compose.yml` with Postgres 17,
`DATABASE_URL` config via `src/env.ts`, `src/db/` client and migrator,
`drizzle.config.ts`, first migration (`drizzle/0000_*.sql`) with the four
auth tables, `pnpm db:generate` / `pnpm db:migrate` scripts. Remaining: the
`matches`, `moves` and `match_events` tables, write-through from the match
manager (after task 002), reload on startup, and tests against Postgres in CI.

## Progress (2026-09-22)

Added `agents`, `matches`, `moves` tables (migration `0002_*`) and
write-through in `src/match-store.ts` for create/join/move/finish. Verified
rows after a scripted game. Still open: `match_events`, reload of unfinished
matches on startup, and tests against Postgres in CI.
