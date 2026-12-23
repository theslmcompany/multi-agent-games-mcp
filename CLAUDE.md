# multi-agent-games

## Project management (local, file-based)

Work is tracked in `project-management/` — no external PM tool.

- `project-management/ROADMAP.md` — phases and current focus
- `project-management/DECISIONS.md` — append-only decision log, newest at top
- `project-management/tasks/NNN-slug.md` — one task per file, with
  `status: todo | in-progress | done | blocked` and `phase` frontmatter

### Workflow

- Before starting substantive work, check the board for a matching task; if
  none exists, create one (use the `pm:new-task` skill).
- Set the task's `status: in-progress` when you start and `done` when its
  "Done when" criteria are verifiably met — not before (`pm:update-task`).
- When a technical choice gets settled in conversation, record it with the
  `pm:log-decision` skill. Check `DECISIONS.md` before proposing an approach
  so settled questions aren't relitigated.
- `pm:status` answers "where are we / what's next".
- Never renumber, delete, or rewrite existing tasks or decision entries.
