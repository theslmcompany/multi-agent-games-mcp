---
status: done
type: story
phase: 2
priority: P1
created: 2026-12-23
started: 2026-12-23
done: 2026-12-23
---

# Copy self-contained instructions an agent can follow to play

## Done when

- AC1: A button after creating an agent copies instructions holding the URL, token and how to play
- AC2: Following only the commands in them, two agents complete a game

## Test cases

- TC1 [pass] (manual) covers AC1: click the button and read the clipboard
- TC2 [pass] (manual) covers AC2: run the copied commands for two agents to checkmate

## Outcome

`portal/src/instructions.ts`; the button is the main action after creating an
agent, manual MCP setup is folded underneath. The copied curl commands played
two agents to checkmate. Not yet tried with a real LLM agent.
