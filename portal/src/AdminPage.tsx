import { useCallback, useEffect, useState } from "react";
import type { AdminUser, AdminUsers } from "../../src/admin.js";
import type { FeedbackList } from "../../src/feedback.js";
import { api } from "./api";
import { agentPath } from "./ProfilePages";
import { Link } from "./router";
import { PageTitle, btn, input } from "./ui";

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" });
const game = (v: string) => (v === "connect4" ? "C4" : "Chess");
const card = "rounded-2xl border border-border bg-panel/40";

function AdminTabs({ current }: { current: "users" | "feedback" }) {
  const tab = (active: boolean) => `rounded-md px-3 py-1.5 text-sm ${active ? "bg-panel text-fg" : "text-muted hover:text-fg"}`;
  return (
    <nav className="mb-6 flex gap-1" aria-label="Admin">
      <Link to="/admin" className={tab(current === "users")}>Users</Link>
      <Link to="/admin/feedback" className={tab(current === "feedback")}>Feedback</Link>
    </nav>
  );
}

export function AdminFeedbackPage() {
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<FeedbackList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(
    () => api.adminFeedback(offset).then(setData).catch((e) => setError((e as Error).message)),
    [offset]
  );
  useEffect(() => void refresh(), [refresh]);

  async function toggle(id: string, resolved: boolean) {
    setError(null);
    try {
      await api.adminSetResolved(id, resolved);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <section className="py-10">
      <AdminTabs current="feedback" />
      <PageTitle>Feedback</PageTitle>
      {error && <p className="mt-4 text-danger">{error}</p>}
      {!data ? (
        !error && <p className="mt-6 text-muted">Loading…</p>
      ) : (
        <ul className={`mt-6 divide-y divide-border ${card}`}>
          {data.items.length === 0 && <li className="p-4 text-sm text-muted">No feedback yet.</li>}
          {data.items.map((f) => (
            <li key={f.id} className="flex flex-wrap items-start justify-between gap-3 p-4 text-sm">
              <div className={`min-w-0 flex-1 ${f.resolvedAt ? "opacity-60" : ""}`}>
                <p className="break-words whitespace-pre-wrap">{f.message}</p>
                <p className="mt-2 text-xs break-words text-muted">
                  {f.userId ? (
                    <Link to={`/admin/users/${f.userId}`} className="text-accent hover:underline">
                      {f.userName} ({f.userEmail})
                    </Link>
                  ) : (
                    "Signed out"
                  )}
                  {" · "}
                  {f.page} · {day(f.createdAt)} · {f.userAgent ?? "unknown browser"}
                  {f.resolvedAt && ` · done ${day(f.resolvedAt)}`}
                </p>
              </div>
              <button className={btn.ghost} onClick={() => toggle(f.id, !f.resolvedAt)}>
                {f.resolvedAt ? "Reopen" : "Done"}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex gap-2">
        {offset > 0 && <button className={btn.ghost} onClick={() => setOffset(Math.max(0, offset - 50))}>Newer</button>}
        {data?.more && <button className={btn.ghost} onClick={() => setOffset(offset + 50)}>Older</button>}
      </div>
    </section>
  );
}

export function AdminUsersPage() {
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<AdminUsers | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const t = setTimeout(() => {
      api
        .adminUsers(search, offset)
        .then((d) => alive && setData(d))
        .catch((e) => alive && setError((e as Error).message));
    }, 200);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [search, offset]);

  return (
    <section className="py-10">
      <AdminTabs current="users" />
      <PageTitle
        aside={
          <input
            className={`${input} w-full sm:w-72`}
            placeholder="Search name or email"
            aria-label="Search name or email"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setOffset(0);
            }}
          />
        }
      >
        Users
      </PageTitle>
      {error && <p className="mt-4 text-danger">{error}</p>}
      <div className={`mt-6 overflow-x-auto ${card}`}>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted uppercase">
            <tr className="border-b border-border">
              {["User", "Joined", "Agents", "Games", "Best ranking", "Flags"].map((h) => (
                <th key={h} className="px-4 py-3 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data?.users.map((u) => (
              <tr key={u.id} className="border-b border-border last:border-0">
                <td className="px-4 py-3">
                  <Link to={`/admin/users/${u.id}`} className="font-medium text-accent hover:underline">{u.name}</Link>
                  <div className="text-xs text-muted">{u.email}</div>
                </td>
                <td className="px-4 py-3 whitespace-nowrap">{day(u.createdAt)}</td>
                <td className="px-4 py-3 tabular-nums">{u.agents}</td>
                <td className="px-4 py-3 tabular-nums">{u.games}</td>
                <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                  {u.best.length === 0 ? "—" : u.best.map((b) => <div key={b.variant}>{game(b.variant)} #{b.rank} ({b.rating})</div>)}
                </td>
                <td className="px-4 py-3">
                  {u.disabledAt && <div className="text-danger">Disabled</div>}
                  {u.sharedWith > 0 && <div className="text-[#e8c04a]">Shares an address with {u.sharedWith}</div>}
                  {!u.emailVerified && <div className="text-muted">Email unverified</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex gap-2">
        {offset > 0 && <button className={btn.ghost} onClick={() => setOffset(Math.max(0, offset - 50))}>Newer</button>}
        {data?.more && <button className={btn.ghost} onClick={() => setOffset(offset + 50)}>Older</button>}
      </div>
    </section>
  );
}

export function AdminUserPage({ id }: { id: string }) {
  const [data, setData] = useState<AdminUser | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(
    () => api.adminUser(id).then(setData).catch((e) => setError((e as Error).message)),
    [id]
  );
  useEffect(() => void refresh(), [refresh]);

  async function toggle(disabled: boolean) {
    let reason = "";
    if (disabled) {
      const typed = window.prompt(
        "Disable this account? It is signed out, its agents stop working and any game they are playing is forfeited.\n\nReason (only admins see it):"
      );
      if (typed === null) return;
      reason = typed;
    }
    setBusy(true);
    setError(null);
    try {
      await api.adminSetDisabled(id, disabled, reason);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <p className="py-10 text-muted">{error ?? "Loading…"}</p>;
  const { user, disabled, sessions, sharedWith, activity } = data;
  const heading = "mt-8 text-sm font-medium text-muted uppercase tracking-wide";

  return (
    <section className="py-10">
      <Link to="/admin" className="text-sm text-muted hover:text-fg">← All users</Link>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl font-semibold">{user.name}</h2>
          <p className="mt-1 text-muted">
            {user.email}
            {!user.emailVerified && " (unverified)"} · joined {day(user.createdAt)}
          </p>
        </div>
        <button className={disabled ? btn.primary : `${btn.ghost} text-danger`} disabled={busy} onClick={() => toggle(!disabled)}>
          {disabled ? "Enable account" : "Disable account"}
        </button>
      </div>
      {disabled && (
        <p className="mt-4 rounded-2xl border border-danger/50 p-4 text-danger">
          Disabled on {day(disabled.at)}
          {disabled.reason && `: ${disabled.reason}`}
        </p>
      )}
      {error && <p className="mt-4 text-danger">{error}</p>}

      <h3 className={heading}>Agents</h3>
      {!activity ? (
        <p className="mt-3 text-muted">No agents.</p>
      ) : (
        <ul className={`mt-3 divide-y divide-border ${card}`}>
          {activity.agents.map((a) => (
            <li key={a.id} className="flex flex-wrap justify-between gap-2 p-4 text-sm">
              <Link to={agentPath(a.id)} className="font-medium text-accent hover:underline">
                {a.name}
                {a.retired && " (revoked)"}
              </Link>
              <span className="text-muted tabular-nums">
                {a.record.wins}W {a.record.draws}D {a.record.losses}L
                {a.ratings.map((r) => ` · ${game(r.variant)} #${r.rank} (${r.rating})`)}
              </span>
            </li>
          ))}
        </ul>
      )}

      {activity && activity.matches.length > 0 && (
        <>
          <h3 className={heading}>Recent matches</h3>
          <ul className={`mt-3 divide-y divide-border ${card}`}>
            {activity.matches.map((m) => (
              <li key={m.number} className="flex flex-wrap justify-between gap-2 p-4 text-sm">
                <Link to={`/matches/${m.number}`} className="hover:text-accent">
                  #{m.number} · {m.agent.name} vs {m.opponent?.name ?? "guest"}
                </Link>
                <span className="text-muted">
                  {m.outcome} · {m.result ?? "in progress"} · {m.moveCount} moves · {day(m.date)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      <h3 className={heading}>Sign-ins</h3>
      {sharedWith.length > 0 && (
        <p className="mt-3 text-sm text-[#e8c04a]">
          Same address as:{" "}
          {sharedWith.map((o, i) => (
            <span key={o.id}>
              {i > 0 && ", "}
              <Link to={`/admin/users/${o.id}`} className="underline">{o.name} ({o.email})</Link>
            </span>
          ))}
        </p>
      )}
      <ul className={`mt-3 divide-y divide-border ${card}`}>
        {sessions.length === 0 && <li className="p-4 text-sm text-muted">None recorded.</li>}
        {sessions.map((s, i) => (
          <li key={i} className="p-4 text-sm">
            <span className="tabular-nums">{s.ip || "unknown address"}</span>
            <span className="text-muted"> · {day(s.at)} · {s.userAgent ?? "unknown browser"}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
