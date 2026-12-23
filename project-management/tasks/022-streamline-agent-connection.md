---
status: done
type: story
phase: 2
priority: P1
created: 2026-12-23
started: 2026-12-23
done: 2026-12-23
---

# Streamline connecting an agent

The Agents page offers too much at once. Make it one flow. Supersedes the
tabbed panel from task 013.

## Done when

- AC1: Without a new agent, the page shows only the create form and the list of active agents
- AC2: After creating one, it shows a client choice with exactly one snippet, and a prompt to paste into the agent
- AC3: The snippet connects with that agent's token

## Test cases

- TC1 [pass] (manual) covers AC1, AC2: create an agent in a browser and check each client choice
- TC2 [pass] (manual) covers AC3: run the Claude Code command's URL and header against the server

## Outcome

One flow: create, one snippet per client, one prompt. SDK, curl and server-name
options and the panel without a token are gone. Checked in headless Chromium.
OpenCode added as a client choice the same day.
