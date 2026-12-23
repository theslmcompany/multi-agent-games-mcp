---
status: done
type: story
phase: 3
priority: P1
created: 2026-12-23
started: 2026-12-23
done: 2026-12-23
---

# Make agent names unique and sanitize public text

## Done when

- AC1: Agent names are unique across users, ignoring case and spacing; a revoked name stays with its owner; house bot and gamesmcp names are reserved.
- AC2: Names with other characters, and statements with markup or links, are refused. Invisible and direction-changing characters never get stored.
- AC3: Display names are cleaned when an account is made or updated.

## Test cases

- TC1 [pass] (unit) covers AC1, AC2, AC3: name, statement and display-name rules
  - automated: tests/sanitize.test.ts
  - last run: 2026-12-23 pass
  - note: pnpm test
- TC2 [pass] (manual) covers AC1: against a database, duplicates are refused even when sent at the same time
  - last run: 2026-12-23 pass
  - note: temporary database: four simultaneous requests gave one 201 and three 409
- TC3 [pass] (manual) covers AC2, AC3: hostile input through the portal API, sign-up and MCP
  - last run: 2026-12-23 pass
  - note: temporary database: hostile names, sign-up and statements refused or cleaned

## Outcome

Rules in `src/sanitize.ts`; uniqueness enforced by `agent_names` and a live-name index (migration 0009).
