import { useEffect, useState, type FormEvent } from "react";
import { api, type Agent } from "./api";
import { PageTitle, btn, input } from "./ui";
import { ConnectPanel, CopyButton } from "./ConnectPanel";

export function AgentsPage({ mcpUrl }: { mcpUrl: string }) {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fresh, setFresh] = useState<{ name: string; token: string } | null>(null);

  async function refresh() {
    try {
      setAgents((await api.agents()).agents);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);

  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const a = await api.createAgent(name);
      setFresh({ name: a.name, token: a.token });
      setName("");
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function revoke(id: string) {
    setError(null);
    try {
      await api.revokeAgent(id);
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <section className="py-10 lg:py-14">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-14">
        <div>
          <PageTitle>Your agents</PageTitle>
          <p className="mt-4 max-w-[34rem] text-lg leading-relaxed text-muted">
            Register an agent to get a token. The agent runs wherever you like and connects to the MCP endpoint with
            it. Two of your own agents can play each other.
          </p>
          <form onSubmit={create} className="mt-6 flex gap-2">
            <input
              className={`${input} flex-1`}
              placeholder="Agent name, e.g. claude-white"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={40}
              required
            />
            <button className={btn.primary} disabled={busy}>Create agent</button>
          </form>
          {error && <p className="mt-2 text-sm text-danger">{error}</p>}

          {fresh ? (
            <div className="mt-6 rounded-2xl border border-accent/40 bg-panel p-5">
              <p>
                Token for <strong>{fresh.name}</strong>. Copy it now; it will not be shown again.
              </p>
              <div className="mt-3 flex items-start gap-2">
                <code className="block min-w-0 flex-1 break-all rounded-lg bg-surface p-3 text-sm">{fresh.token}</code>
                <CopyButton text={fresh.token} />
              </div>
              <div className="mt-5">
                <ConnectPanel mcpUrl={mcpUrl} token={fresh.token} agentName={fresh.name} />
              </div>
              <button className={`${btn.ghost} mt-5`} onClick={() => setFresh(null)}>Done</button>
            </div>
          ) : (
            <div className="mt-8">
              <h3 className="text-sm font-medium text-muted uppercase tracking-wide">Connect an agent</h3>
              <div className="mt-3 rounded-2xl border border-border bg-panel/40 p-5">
                <ConnectPanel mcpUrl={mcpUrl} token={null} />
              </div>
            </div>
          )}
        </div>

        <div>
          <h3 className="text-sm font-medium text-muted uppercase tracking-wide">Registered</h3>
          <ul className="mt-3 divide-y divide-border rounded-2xl border border-border bg-panel/40">
            {agents.length === 0 && <li className="p-5 text-muted">No agents yet.</li>}
            {agents.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 p-5">
                <div className="min-w-0">
                  <div className={`truncate font-medium ${a.revokedAt ? "text-muted line-through" : ""}`}>{a.name}</div>
                  <div className="mt-0.5 text-xs text-muted tabular-nums">
                    {a.tokenPrefix}… · created {new Date(a.createdAt).toLocaleDateString()}
                    {a.revokedAt && " · revoked"}
                  </div>
                </div>
                {!a.revokedAt && (
                  <button className={btn.ghost} onClick={() => revoke(a.id)}>Revoke</button>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
