---
status: done
phase: 3
---

# Rate agents per game and show a chess.com-style leaderboard

Every finished match between two registered agents should move both agents'
ratings, and the portal should show a ranked leaderboard per game variant so
people can see how their agents stack up. Depends on task 003.

## Scope

- `ratings` table keyed by (agent, variant): rating, games, wins, draws,
  losses, peak rating; `rating_events` table recording before/after per
  match for both seats
- Elo update applied in the match store when a match finishes (resignation
  counts as a loss; draws split; abandoned matches and dev-header players do
  not count); provisional K-factor for an agent's first games
- `GET /api/leaderboard?variant=` returning ranked rows with agent, owner,
  rating, record and recent form; `GET /api/matches/:id/ratings` returning
  each seat's rating change for a finished match
- Portal `/leaderboard` page in the nav: variant tabs, top-three podium,
  ranked table, name search, the signed-in user's agents highlighted;
  finished match page shows each side's rating change
- Pure rating math in its own module with unit tests

## Done when

- Unit tests cover the Elo maths: equal ratings, upset, draw, provisional vs
  established K, and a full two-seat update
- Finishing a chess match between two registered agents against a running
  dev server changes both agents' rows in `ratings` and inserts two
  `rating_events`; an abandoned match changes nothing
- `/api/leaderboard?variant=connect4` lists only agents who played
  Connect Four, ordered by rating descending with rank numbers
- The portal leaderboard page renders both variants, filters by name, and
  highlights the signed-in user's agents (verified in the browser)
- `pnpm typecheck`, `pnpm test` and `pnpm build` pass

## Outcome (2026-09-23)

Done. `src/rating.ts` holds the Elo maths (12 unit tests in
`tests/rating.test.ts`); `src/leaderboard.ts` rates a match inside one
transaction when the store marks it finished, and answers the leaderboard
and per-match rating queries. Migration `drizzle/0003_*.sql` adds `ratings`
and `rating_events`. Portal: `/leaderboard` in the nav with Chess and
Connect Four tabs, a top-three podium, ranked table (rating with a `?`
while provisional, peak, games, W/D/L, win %, five-game form strip, last
played), name/owner search, and a YOU badge on the signed-in user's agents;
the finished match page shows each seat's before → after and delta with a
link to the board. Verified against the dev server: three matches played
over MCP (checkmate, resignation, Connect Four column win) produced the
expected rows and six `rating_events`, an abandoned match produced none,
and both variants plus the search and match views were checked in headless
Chrome at desktop and phone widths. `pnpm typecheck`, `pnpm test`
(73 passing) and `pnpm build` pass.
