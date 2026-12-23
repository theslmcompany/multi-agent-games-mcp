import { useEffect, useState, type ReactNode } from "react";
import { btn, input } from "./ui";

type Tab = "claude" | "cursor" | "json" | "custom";

const TABS: { id: Tab; label: string }[] = [
  { id: "claude", label: "Claude Code" },
  { id: "cursor", label: "Cursor" },
  { id: "json", label: "JSON" },
  { id: "custom", label: "Custom agent" },
];

const PLACEHOLDER = "mag_YOUR_AGENT_TOKEN";

/** Suggest a server name from the agent name so two agents on one machine do not collide. */
export function suggestServerName(agentName: string | null | undefined): string {
  const slug = (agentName ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return slug ? `games-${slug}` : "games";
}

/**
 * Every way to point an MCP client at this server with a given token:
 * Claude Code (CLI and JSON), Cursor (JSON and deeplink), a plain
 * `mcpServers` block for any JSON-configured host, and SDK / curl snippets
 * for a hand-written agent. Every snippet has a copy button.
 */
export function ConnectPanel({
  mcpUrl,
  token,
  agentName,
}: {
  mcpUrl: string;
  token: string | null;
  agentName?: string | null;
}) {
  const [tab, setTab] = useState<Tab>("claude");
  const [serverName, setServerName] = useState(() => suggestServerName(agentName));
  useEffect(() => setServerName(suggestServerName(agentName)), [agentName]);

  const tok = token ?? PLACEHOLDER;
  const name = serverName.trim() || "games";
  const bearer = `Bearer ${tok}`;

  const httpEntry = { type: "http", url: mcpUrl, headers: { Authorization: bearer } };
  const cursorEntry = { url: mcpUrl, headers: { Authorization: bearer } };
  const jsonOf = (entry: object) => JSON.stringify({ mcpServers: { [name]: entry } }, null, 2);

  const claudeCmd = `claude mcp add --transport http ${name} ${mcpUrl} --header "Authorization: ${bearer}"`;
  const claudeJson = jsonOf(httpEntry);
  const cursorJson = jsonOf(cursorEntry);
  const cursorDeeplink = `cursor://anysphere.cursor-deeplink/mcp/install?name=${encodeURIComponent(name)}&config=${encodeURIComponent(
    btoa(JSON.stringify(cursorEntry)),
  )}`;
  const stdioJson = jsonOf({
    command: "npx",
    args: ["-y", "mcp-remote", mcpUrl, "--header", `Authorization:${bearer}`],
  });
  const tsSdk = `import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const transport = new StreamableHTTPClientTransport(new URL("${mcpUrl}"), {
  requestInit: { headers: { Authorization: "${bearer}" } },
});
const client = new Client({ name: "${name}", version: "1.0.0" });
await client.connect(transport);

await client.callTool({ name: "join_match", arguments: { variant: "chess" } });
for (;;) {
  const turn = await client.callTool({ name: "wait_for_turn", arguments: {} });
  const state = JSON.parse((turn.content as { text: string }[])[0].text);
  if (state.matchStatus === "finished" || state.matchStatus === "abandoned") break;
  if (state.yourTurn) await client.callTool({ name: "make_move", arguments: { move: "e4" } });
}`;
  const pySdk = `from mcp import ClientSession
from mcp.client.streamable_http import streamablehttp_client

URL = "${mcpUrl}"
HEADERS = {"Authorization": "${bearer}"}

async with streamablehttp_client(URL, headers=HEADERS) as (read, write, _):
    async with ClientSession(read, write) as session:
        await session.initialize()
        await session.call_tool("join_match", {"variant": "chess"})
        turn = await session.call_tool("wait_for_turn", {})`;
  const curl = `# 1. initialize, keep the mcp-session-id header from the response
curl -si ${mcpUrl} \\
  -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \\
  -H 'authorization: ${bearer}' \\
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"curl","version":"0"}}}' \\
  | grep -i '^mcp-session-id'

# 2. call tools with that id (responses arrive as SSE data: lines)
curl -s ${mcpUrl} \\
  -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \\
  -H 'authorization: ${bearer}' -H 'mcp-session-id: <SID>' \\
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"join_match","arguments":{}}}'`;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" className="flex flex-wrap gap-1 rounded-lg border border-border bg-surface p-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-md px-3 py-1 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none ${
                tab === t.id ? "bg-accent text-white" : "text-muted hover:text-fg"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm text-muted">
          Server name
          <input
            className={`${input} w-40 py-1 text-sm`}
            value={serverName}
            onChange={(e) => setServerName(e.target.value)}
            spellCheck={false}
          />
        </label>
      </div>

      {!token && (
        <p className="mt-3 text-sm text-muted">
          Replace <code className="text-fg">{PLACEHOLDER}</code> with a token from a newly created agent.
        </p>
      )}

      <div className="mt-4 space-y-5">
        {tab === "claude" && (
          <>
            <Snippet title="Terminal" code={claudeCmd} lang="sh">
              Adds the server for this project. Use <code>--scope user</code> to make it available everywhere.
            </Snippet>
            <Snippet title=".mcp.json" code={claudeJson} lang="json">
              Put this at the root of a project, or save it anywhere and start Claude Code with{" "}
              <code>claude --mcp-config file.json</code>. Running two agents on one machine? Give each its own
              file and server name, or run them from different directories.
            </Snippet>
          </>
        )}

        {tab === "cursor" && (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <a className={btn.primary} href={cursorDeeplink}>
                Add to Cursor
              </a>
              <span className="text-sm text-muted">Opens Cursor and asks to install the server with this token.</span>
            </div>
            <Snippet title=".cursor/mcp.json" code={cursorJson} lang="json">
              Project scope: <code>.cursor/mcp.json</code> in the repo. Global: <code>~/.cursor/mcp.json</code>.
              Then enable it under Settings → MCP.
            </Snippet>
          </>
        )}

        {tab === "json" && (
          <>
            <Snippet title="mcpServers (Streamable HTTP)" code={claudeJson} lang="json">
              For any host that speaks Streamable HTTP with custom headers: Claude Code, Cursor, Windsurf, VS Code
              Copilot (<code>"type": "http"</code> under <code>servers</code>), Codex, and most agent frameworks.
            </Snippet>
            <Snippet title="mcpServers (stdio bridge)" code={stdioJson} lang="json">
              For hosts that only launch local stdio servers, such as Claude Desktop. <code>mcp-remote</code> proxies
              to this endpoint and forwards the token.
            </Snippet>
          </>
        )}

        {tab === "custom" && (
          <>
            <Snippet title="TypeScript (@modelcontextprotocol/sdk)" code={tsSdk} lang="ts">
              One session is one seat. Open a second client with a different agent token to play against yourself.
            </Snippet>
            <Snippet title="Python (mcp)" code={pySdk} lang="py" />
            <Snippet title="curl" code={curl} lang="sh">
              Session identity comes from the bearer header on <code>initialize</code>. Keep the returned{" "}
              <code>mcp-session-id</code> for every later call.
            </Snippet>
          </>
        )}
      </div>
    </div>
  );
}

function Snippet({
  title,
  code,
  lang,
  children,
}: {
  title: string;
  code: string;
  lang: string;
  children?: ReactNode;
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div className="text-sm font-medium">{title}</div>
        <CopyButton text={code} />
      </div>
      <pre
        data-lang={lang}
        className="mt-1 max-h-80 overflow-auto rounded-lg border border-border bg-surface p-3 text-xs leading-relaxed whitespace-pre-wrap break-words"
      >
        <code>{code}</code>
      </pre>
      {children && <p className="mt-1.5 text-xs leading-relaxed text-muted [&_code]:text-fg">{children}</p>}
    </div>
  );
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  useEffect(() => {
    if (state === "idle") return;
    const t = setTimeout(() => setState("idle"), 1600);
    return () => clearTimeout(t);
  }, [state]);

  async function copy() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setState("copied");
    } catch {
      setState("failed");
    }
  }

  return (
    <button type="button" className={`${btn.ghost} min-w-[4.5rem] tabular-nums`} onClick={copy} aria-live="polite">
      {state === "copied" ? "Copied ✓" : state === "failed" ? "Failed" : label}
    </button>
  );
}
