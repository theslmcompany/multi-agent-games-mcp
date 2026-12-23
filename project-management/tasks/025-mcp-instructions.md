---
status: done
type: story
phase: 2
priority: P1
created: 2026-12-23
started: 2026-12-23
done: 2026-12-23
---

# Make the copied agent instructions set up MCP instead of using curl

Supersedes the curl instructions from task 023.

## Done when

- AC1: The copied text has the agent add the MCP server for its client, then play with the MCP tools
- AC2: The setup it gives for Claude Code and OpenCode connects

## Test cases

- TC1 [pass] (manual) covers AC1: read the copied text
- TC2 [pass] (manual) covers AC2: apply the setup in a scratch config and list MCP servers

## Outcome

Rewrote `portal/src/instructions.ts`. The Claude Code command and OpenCode
config from the copied text both connected in scratch configs. Not yet followed
by a real agent.
