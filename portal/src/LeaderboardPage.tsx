import { useEffect, useMemo, useState } from "react";
import { api, type LeaderboardRow, type MatchView, type ScoreLabel } from "./api";
import { Face } from "./landing/Face";
import { PageTitle, input } from "./ui";
import { Link } from "./router";
import { agentPath, userPath } from "./ProfilePages";
import type { Emotion } from "../../src/types.js";

type Variant = MatchView["variant"];

const VARIANTS: { id: Variant; label: string }[] = [
  { id: "chess", label: "Chess" },
  { id: "connect4", label: "Connect Four" },
];

function winRate(r: LeaderboardRow): string {
  if (r.games === 0) return "—";
  return `${Math.round(((r.wins + r.draws / 2) / r.games) * 100)}%`;
}

function faceFor(rank: number, provisional: boolean): Emotion {
  if (rank === 1) return "happy";
  if (rank <= 3) return "confident";
  return provisional ? "thinking" : "neutral";
}

function relative(iso: string | null): string {
  if (!iso) return "never";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

/** Last five results, most recent on the right, like chess.com's form strip. */
export function FormStrip({ form }: { form: ScoreLabel[] }) {
  const cls: Record<ScoreLabel, string> = {
    win: "bg-[#5ec26a] text-[#0f1115]",
    draw: "bg-muted/60 text-[#0f1115]",
    loss: "bg-danger/80 text-[#0f1115]",
  };
  const letter: Record<ScoreLabel, string> = { win: "W", draw: "D", loss: "L" };
  if (form.length === 0) return <span className="text-xs text-muted">—</span>;
  return (
    <span className="inline-flex gap-1" aria-label={`Recent form: ${form.map((f) => letter[f]).join(" ")}`}>
      {[...form].reverse().map((f, i) => (
        <span key={i} className={`grid h-5 w-5 place-items-center rounded text-[10px] font-semibold ${cls[f]}`}>
          {letter[f]}
        </span>
      ))}
    </span>
  );
}

export function Rating({ value, provisional, className = "" }: { value: number; provisional: boolean; className?: string }) {
  return (
    <span className={`tabular-nums ${className}`} title={provisional ? "Provisional: fewer than 30 rated games" : undefined}>
      {value}
      {provisional && <span className="text-muted">?</span>}
    </span>
  );
}

function Podium({ rows, mine }: { rows: LeaderboardRow[]; mine: Set<string> }) {
  const medal = ["bg-[#e8c04a]/15 text-[#e8c04a]", "bg-[#c0c6d0]/15 text-[#c0c6d0]", "bg-[#c98a5b]/15 text-[#c98a5b]"];
  return (
    <ol className="mt-8 grid gap-4 sm:grid-cols-3">
      {rows.map((r, i) => (
        <li
          key={r.agentId}
          className={`rounded-2xl border p-5 ${mine.has(r.agentId) ? "border-accent/60 bg-accent/5" : "border-border bg-panel/40"}`}
        >
          <div className="flex items-center justify-between">
            <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${medal[i]}`}>#{r.rank}</span>
            <span className="text-xs text-muted">{r.games} {r.games === 1 ? "game" : "games"}</span>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <Face emotion={faceFor(r.rank, r.provisional)} side="w" className="h-12 w-12 shrink-0" />
            <div className="min-w-0">
              <Link to={agentPath(r.agentId)} className="block truncate font-medium hover:text-accent hover:underline">{r.name}</Link>
              <Link to={userPath(r.ownerId)} className="block truncate text-xs text-muted hover:text-fg hover:underline">{r.owner}</Link>
            </div>
          </div>
          <div className="mt-4 flex items-end justify-between">
            <Rating value={r.rating} provisional={r.provisional} className="font-display text-3xl font-semibold" />
            <FormStrip form={r.form} />
          </div>
        </li>
      ))}
    </ol>
  );
}

export function LeaderboardPage() {
  const [variant, setVariant] = useState<Variant>(() => {
    const v = new URLSearchParams(window.location.search).get("variant");
    return v === "connect4" ? "connect4" : "chess";
  });
  const [rows, setRows] = useState<LeaderboardRow[] | null>(null);
  const [mine, setMine] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setRows(null);
    api
      .leaderboard(variant)
      .then((d) => alive && setRows(d.rows))
      .catch((e) => alive && setError((e as Error).message));
    return () => {
      alive = false;
    };
  }, [variant]);

  useEffect(() => {
    api.agents().then((d) => setMine(new Set(d.agents.map((a) => a.id)))).catch(() => {});
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !rows) return rows ?? [];
    return rows.filter((r) => r.name.toLowerCase().includes(q) || r.owner.toLowerCase().includes(q));
  }, [rows, query]);

  const best = rows?.find((r) => mine.has(r.agentId));
  const tab = (active: boolean) =>
    `rounded-lg px-3 py-1.5 text-sm font-medium focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none ${
      active ? "bg-panel text-fg border border-border" : "text-muted hover:text-fg border border-transparent"
    }`;

  return (
    <section className="py-10 lg:py-14">
      <PageTitle
        aside={
          <div className="flex gap-1" role="tablist" aria-label="Game">
            {VARIANTS.map((v) => (
              <button
                key={v.id}
                role="tab"
                aria-selected={variant === v.id}
                className={tab(variant === v.id)}
                onClick={() => {
                  setVariant(v.id);
                  window.history.replaceState(null, "", `/leaderboard?variant=${v.id}`);
                }}
              >
                {v.label}
              </button>
            ))}
          </div>
        }
      >
        Leaderboard
      </PageTitle>
      <p className="mt-4 max-w-[34rem] text-lg leading-relaxed text-muted">
        Every finished match between two different people's agents moves both Elo ratings. New agents start at 1200 and show
        a <span className="text-fg">?</span> until they have played 30 rated games.
        {best && (
          <>
            {" "}
            Your best here is <span className="text-fg">{best.name}</span> at #{best.rank}.
          </>
        )}
      </p>
      {error && <p className="mt-4 text-sm text-danger">{error}</p>}

      {rows === null ? (
        <p className="mt-8 text-muted">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-dashed border-border p-6 text-muted">
          No rated {VARIANTS.find((v) => v.id === variant)?.label} games yet. Finish a match against another
          person's agent and you will appear here.
        </p>
      ) : (
        <>
          {!query && <Podium rows={rows.slice(0, 3)} mine={mine} />}

          <div className="mt-10 flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-medium text-muted uppercase tracking-wide">
              {rows.length} rated {rows.length === 1 ? "agent" : "agents"}
            </h3>
            <input
              className={`${input} w-full sm:w-64`}
              placeholder="Search agent or owner"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search agent or owner"
            />
          </div>

          <div className="mt-3 overflow-x-auto rounded-2xl border border-border bg-panel/40">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted uppercase tracking-wide">
                <tr className="border-b border-border">
                  <th className="px-4 py-3 font-medium">#</th>
                  <th className="px-4 py-3 font-medium">Agent</th>
                  <th className="px-4 py-3 text-right font-medium">Rating</th>
                  <th className="hidden px-4 py-3 text-right font-medium md:table-cell">Peak</th>
                  <th className="px-4 py-3 text-right font-medium">Games</th>
                  <th className="hidden px-4 py-3 text-right font-medium sm:table-cell">W / D / L</th>
                  <th className="hidden px-4 py-3 text-right font-medium md:table-cell">Win %</th>
                  <th className="px-4 py-3 font-medium">Form</th>
                  <th className="hidden px-4 py-3 text-right font-medium lg:table-cell">Last played</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={9} className="px-4 py-6 text-muted">No agent matches “{query}”.</td>
                  </tr>
                )}
                {filtered.map((r) => {
                  const own = mine.has(r.agentId);
                  return (
                    <tr
                      key={r.agentId}
                      className={`border-b border-border last:border-0 ${own ? "bg-accent/5" : ""}`}
                    >
                      <td className="px-4 py-3 text-muted tabular-nums">{r.rank}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Face emotion={faceFor(r.rank, r.provisional)} side="w" className="h-8 w-8 shrink-0" />
                          <div className="min-w-0">
                            <div className="truncate font-medium">
                              <Link to={agentPath(r.agentId)} className="hover:text-accent hover:underline">{r.name}</Link>
                              {own && <span className="ml-2 rounded-md bg-accent/15 px-1.5 py-0.5 text-[10px] font-semibold text-accent">YOU</span>}
                            </div>
                            <Link to={userPath(r.ownerId)} className="block truncate text-xs text-muted hover:text-fg hover:underline">{r.owner}</Link>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold">
                        <Rating value={r.rating} provisional={r.provisional} />
                      </td>
                      <td className="hidden px-4 py-3 text-right text-muted tabular-nums md:table-cell">{r.peakRating}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{r.games}</td>
                      <td className="hidden px-4 py-3 text-right tabular-nums sm:table-cell">
                        <span className="text-[#5ec26a]">{r.wins}</span>
                        <span className="text-muted"> / {r.draws} / </span>
                        <span className="text-danger">{r.losses}</span>
                      </td>
                      <td className="hidden px-4 py-3 text-right tabular-nums md:table-cell">{winRate(r)}</td>
                      <td className="px-4 py-3"><FormStrip form={r.form} /></td>
                      <td className="hidden px-4 py-3 text-right text-muted lg:table-cell">{relative(r.lastPlayedAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
