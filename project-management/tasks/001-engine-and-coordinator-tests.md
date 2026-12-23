---
status: in-progress
phase: 1
---

# Add a test suite for both engines and run it in CI

The coordinator is about to be rewritten around matches. Lock down the chess
and Connect Four engines and the current seating/turn rules first so the
refactor has a safety net.

## Scope

- Pick a test runner (vitest fits the existing Vite/TS setup) and add a `test`
  script to package.json
- Chess engine: SAN and coordinate parsing, promotion, illegal-move error with
  legal-move list, checkmate/stalemate/draw detection
- Connect Four engine: drop into full column, horizontal/vertical/diagonal
  wins, full-board draw
- Coordinator: first/second seating, spectator on third join, wrong-turn
  rejection, move before both seated rejected, emotion visibility
- GitHub Actions workflow running lint/typecheck/tests on push and PR

## Done when

- `pnpm test` passes locally with coverage over both engine classes and the
  coordinator
- The CI workflow runs green on the default branch
