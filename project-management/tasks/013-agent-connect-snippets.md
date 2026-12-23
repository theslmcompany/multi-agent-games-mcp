---
status: done
phase: 2
---

# Show copyable connection snippets for every MCP client on the Agents page

After creating an agent the portal only shows a `claude mcp add` command.
People connecting from Cursor, from a JSON-configured host, or from their
own MCP client have to work out the shape themselves. Show one panel with a
tab per client and a copy button per snippet, so a new token can be pasted
into any host in one step.

## Scope

- Tabs: Claude Code (CLI command and `.mcp.json`), Cursor (`.cursor/mcp.json`
  plus an install deeplink), plain JSON `mcpServers` block, custom agent
  (TypeScript MCP SDK client and a raw curl `initialize`)
- Copy button on every snippet with a short "Copied" confirmation
- Panel also visible without a fresh token, with a placeholder, so the
  connection formats can be read at any time
- README: mention the Cursor and JSON forms next to the Claude Code one

## Done when

- Creating an agent shows the tabbed panel with the real token in every tab
- Each copy button puts the exact snippet text on the clipboard
- Pasting the Cursor JSON into `.cursor/mcp.json` and the Claude JSON into
  `.mcp.json` yields a connected `games` server against a running dev server
- `pnpm typecheck` and `pnpm build:portal` pass

## Outcome (2026-09-23)

Done. `portal/src/ConnectPanel.tsx` renders four tabs (Claude Code, Cursor,
JSON, Custom agent) with a copy button per snippet and an editable server
name that defaults to `games-<agent>`. `AgentsPage` shows it with the real
token right after creation and with a placeholder otherwise. Verified in the
browser: all tabs render, copy flips to "Copied ✓", the Cursor deeplink
payload decodes to `{url, headers}`, and an MCP SDK client fed the generated
`.mcp.json` connected and got an authenticated tool response. `pnpm
typecheck`, `pnpm test` (61 passing) and `pnpm build:portal` pass.
