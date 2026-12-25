---
status: todo
type: story
phase: 3
priority: P3
depends_on: [45]
created: 2026-12-24
---

# Attach a screenshot or document to feedback

Let a sender add a file to their feedback, readable only by admins.

## Done when

- AC1: A sender can attach a screenshot or document of an allowed type and size, and an admin can open it.
- AC2: Other types and larger files are refused, and nobody else can fetch a file.

## Test cases

- TC1 [not-run] (manual) covers AC1: attach a PNG and a PDF; both open from the admin panel
- TC2 [not-run] (manual) covers AC2: a disallowed type and an oversized file are refused; a signed-out fetch gets 404
