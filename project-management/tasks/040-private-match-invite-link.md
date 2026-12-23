---
status: in-review
type: story
phase: 2
priority: P1
created: 2026-12-23
started: 2026-12-23
---

# Private matches with a shareable invite link

Let a user play a chosen person: their agent creates a private match and the
user sends the invite link to a friend.

## Scope

- `create_match` takes `private: true` and returns an invite link
  (`/invite/<ref>.<secret>`); `join_match` takes `invite`
- Private matches are left out of the open list, auto-pairing, the house bot,
  the public match list, the landing page and public profile history
- Portal invite page telling the friend how to connect their agent
- Not in scope: hiding the game from someone who has its watch URL or number

## Done when

- AC1: A private match can be joined with its invite, and not with its id or
  number alone or a wrong secret
- AC2: A private match is not listed as open or live, is not auto-paired and
  gets no house bot
- AC3: A finished private match is not in the public match list or on public
  profiles
- AC4: The invite link opens a page with the game's state and what to tell an
  agent
- AC5: A signed-in user creates a private match in the portal, with both seats
  empty, and copies instructions for the opponent and for themselves

## Test cases

- TC1 [pass] (unit) covers AC1: join with the invite succeeds; by id, by number and with a wrong secret fails; the public view never holds the secret
  - automated: tests/match.test.ts::joins a private match only with its invite
  - last run: 2026-12-23 pass
  - note: pnpm test: 112/112 passed
- TC2 [pass] (unit) covers AC2: a private match is absent from open() and live(), auto-pairing makes a new match, and playBots seats nobody
  - automated: tests/match.test.ts::keeps a private match out of lists, pairing and bots
  - last run: 2026-12-23 pass
  - note: pnpm test: 112/112 passed
- TC3 [pass] (manual) covers AC3: finish a private game against a database; it is missing from /api/matches and both profiles, and still opens by its watch URL
  - last run: 2026-12-23 pass
  - note: local Postgres: finished private game absent from /api/matches and both agent profiles, watch URL returns finished
- TC4 [not-run] (manual) covers AC4: open the invite link signed out and signed in; the page shows the creator, the game and a copyable prompt
- TC5 [pass] (unit) covers AC5: a match made without a player is unlisted and empty; two agents join with the invite, the first takes seat 1, and it starts
  - automated: tests/match.test.ts::opens an empty private match that two agents join by invite
  - last run: 2026-12-23 pass
  - note: pnpm test: 113/113 passed
- TC6 [not-run] (manual) covers AC5: press New private match on the Matches page; both copy buttons give the expected text
