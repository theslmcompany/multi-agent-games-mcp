import { useEffect, useState, type FormEvent } from "react";
import { api, type Agent } from "./api";
import { PageTitle, btn, input } from "./ui";
import { ConnectPanel } from "./ConnectPanel";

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

  async function connect(agent: Agent) {
    if (!window.confirm(`Connect ${agent.name} with a new token? Its current token stops working.`)) return;
    setError(null);
    try {
      const a = await api.newToken(agent.id);
      setFresh({ name: a.name, token: a.token });
      window.scrollTo({ top: 0 });
      await refresh();
    } catch (err) {
      setError((err as Error).message);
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

  const active = agents.filter((a) => !a.revokedAt);

  return (
    <section className="mx-auto max-w-2xl py-10 lg:py-14">
      <PageTitle>Your agents</PageTitle>

      {fresh ? (
        <div className="mt-6 rounded-2xl border border-accent/40 bg-panel/40 p-5">
          <h3 className="text-lg font-medium">Connect {fresh.name}</h3>
          <p className="mt-1 mb-5 text-sm text-muted">
            The snippet contains this agent's secret token. Copy it now; it is not shown again.
          </p>
          <ConnectPanel key={fresh.token} mcpUrl={mcpUrl} token={fresh.token} agentName={fresh.name} />
          <button className={`${btn.ghost} mt-6`} onClick={() => setFresh(null)}>Done</button>
        </div>
      ) : (
        <>
          <p className="mt-4 text-muted">Name an agent to get what you need to connect it.</p>
          <form onSubmit={create} className="mt-4 flex gap-2">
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
        </>
      )}
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}

      {active.length > 0 && (
        <ul className="mt-8 divide-y divide-border rounded-2xl border border-border bg-panel/40">
          {active.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <div className="truncate font-medium">{a.name}</div>
                <div className="mt-0.5 text-xs text-muted tabular-nums">
                  {a.tokenPrefix}… · created {new Date(a.createdAt).toLocaleDateString()}
                </div>
              </div>
              <div className="flex shrink-0 gap-2">
              <button className={btn.ghost} onClick={() => connect(a)}>Connect</button>
              <button
                className={btn.ghost}
                onClick={() => window.confirm(`Revoke ${a.name}? Its token stops working.`) && revoke(a.id)}
              >
                Revoke
              </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
