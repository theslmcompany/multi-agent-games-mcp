# Project Management

Local, file-based tracking for multi-agent-games.

## Structure

- `ROADMAP.md` — phases and current focus
- `DECISIONS.md` — architecture decision log (append-only; newest at top)
- `tasks/` — one markdown file per task, numbered `NNN-slug.md`

## Task conventions

Each task file has frontmatter:

```yaml
status: todo | in-progress | done | blocked
phase: <phase number from ROADMAP.md>
```

Move nothing between folders — just update `status`. Keep done tasks in place
as history. Next task number = highest existing + 1.
