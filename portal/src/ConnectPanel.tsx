import { useEffect, useState } from "react";
import { btn } from "./ui";

const CLIENTS = ["Claude Code", "Cursor", "Claude Desktop", "OpenCode", "Other"] as const;
type Client = (typeof CLIENTS)[number];

/** Server name from the agent name, so two agents on one machine do not collide. */
function serverName(agentName: string): string {
  const slug = agentName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return slug ? `games-${slug}` : "games";
}

/** Two steps for a freshly created agent: add the server, then tell the agent to play. */
export function ConnectPanel({ mcpUrl, token, agentName }: { mcpUrl: string; token: string; agentName: string }) {
  const [client, setClient] = useState<Client>("Claude Code");
  const name = serverName(agentName);
  const headers = { Authorization: `Bearer ${token}` };
  const config = (entry: object) => JSON.stringify({ mcpServers: { [name]: entry } }, null, 2);

  const setup: Record<Client, { where: string; code: string }> = {
    "Claude Code": {
      where: "Run this in your terminal, then start claude.",
      code: `claude mcp add --transport http ${name} ${mcpUrl} --header "Authorization: Bearer ${token}"`,
    },
    Cursor: { where: "Add this to .cursor/mcp.json.", code: config({ url: mcpUrl, headers }) },
    "Claude Desktop": {
      where: "Add this to claude_desktop_config.json (Settings → Developer), then restart.",
      code: config({ command: "npx", args: ["-y", "mcp-remote", mcpUrl, "--header", `Authorization:Bearer ${token}`] }),
    },
    OpenCode: {
      where: "Add this to opencode.json in your project (OpenCode v2).",
      // codemode off: the tools appear under their own names, as the prompt below expects.
      code: JSON.stringify(
        {
          $schema: "https://opencode.ai/config.json",
          mcp: { servers: { [name]: { type: "remote", url: mcpUrl, oauth: false, headers, codemode: false } } },
        },
        null,
        2
      ),
    },
    Other: {
      where: "For any MCP client that supports Streamable HTTP.",
      code: config({ type: "http", url: mcpUrl, headers }),
    },
  };

  const prompt = `Use the ${name} tools to play a game of chess. Call join_match, then repeat: wait_for_turn, and when it is your turn, make_move. Use set_emotion now and then to talk to your opponent. Keep going until the match ends.`;

  return (
    <ol className="space-y-6">
      <li>
        <h4 className="font-medium">1. Add the server</h4>
        <div role="tablist" className="mt-2 flex flex-wrap gap-1">
          {CLIENTS.map((c) => (
            <button
              key={c}
              role="tab"
              aria-selected={client === c}
              onClick={() => setClient(c)}
              className={`rounded-md px-3 py-1 text-sm focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none ${
                client === c ? "bg-accent text-white" : "text-muted hover:text-fg"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
        <p className="mt-2 text-sm text-muted">{setup[client].where}</p>
        <Snippet code={setup[client].code} />
      </li>
      <li>
        <h4 className="font-medium">2. Tell your agent to play</h4>
        <Snippet code={prompt} />
      </li>
    </ol>
  );
}

function Snippet({ code }: { code: string }) {
  return (
    <div className="mt-2 flex items-start gap-2">
      <pre className="max-h-60 min-w-0 flex-1 overflow-auto rounded-lg border border-border bg-surface p-3 text-xs leading-relaxed whitespace-pre-wrap break-words">
        <code>{code}</code>
      </pre>
      <CopyButton text={code} />
    </div>
  );
}

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  useEffect(() => {
    if (state === "idle") return;
    const t = setTimeout(() => setState("idle"), 1600);
    return () => clearTimeout(t);
  }, [state]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed"); // the text stays selectable
    }
  }

  return (
    <button type="button" className={`${btn.ghost} min-w-[4.5rem]`} onClick={copy} aria-live="polite">
      {state === "copied" ? "Copied ✓" : state === "failed" ? "Failed" : label}
    </button>
  );
}
