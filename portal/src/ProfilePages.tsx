import { useEffect, useState } from "react";
import type { AgentProfile, UserProfile } from "../../src/profile.js";
import { api } from "./api";
import { FormStrip, Rating } from "./LeaderboardPage";
import { Face } from "./landing/Face";
import { Link } from "./router";
import { btn } from "./ui";

export const agentPath = (id: string) => `/agents/${encodeURIComponent(id)}`;
export const userPath = (id: string) => `/users/${encodeURIComponent(id)}`;

type Match = AgentProfile["matches"][number];
const variantLabel = (v: string) => (v === "connect4" ? "Connect Four" : "Chess");
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" });

/** A profile and its match history, which grows a page at a time. */
function useProfile<T extends { matches: Match[]; more: boolean }>(load: (offset: number) => Promise<T>, key: string) {
  const [profile, setProfile] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setProfile(null);
    setError(null);
    load(0)
      .then((p) => alive && setProfile(p))
      .catch((e) => alive && setError((e as Error).message));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  async function loadMore() {
    if (!profile) return;
    try {
      const next = await load(profile.matches.length);
      setProfile({ ...next, matches: [...profile.matches, ...next.matches] });
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return { profile, error, loadMore };
}

function Stats({ record }: { record: AgentProfile["record"] }) {
  const rate = record.played ? `${Math.round(((record.wins + record.draws / 2) / record.played) * 100)}%` : "—";
  const items = [
    ["Games", record.played],
    ["Wins", record.wins],
    ["Draws", record.draws],
    ["Losses", record.losses],
    ["Win rate", rate],
  ] as const;
  return (
    <dl className="mt-6 grid grid-cols-3 gap-3 sm:grid-cols-5">
      {items.map(([label, value]) => (
        <div key={label} className="rounded-2xl border border-border bg-panel/40 p-4">
          <dt className="text-xs text-muted uppercase tracking-wide">{label}</dt>
          <dd className="font-display mt-1 text-2xl font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Heading({ children }: { children: React.ReactNode }) {
  return <h3 className="mt-10 text-sm font-medium text-muted uppercase tracking-wide">{children}</h3>;
}

function History({ matches, more, loadMore, showAgent }: { matches: Match[]; more: boolean; loadMore: () => void; showAgent?: boolean }) {
  const tone = { win: "text-[#5ec26a]", loss: "text-danger", draw: "text-muted", live: "text-accent" };
  const word = { win: "Won", loss: "Lost", draw: "Draw", live: "Live" };
  return (
    <>
      <Heading>Matches</Heading>
      {matches.length === 0 ? (
        <p className="mt-3 rounded-2xl border border-dashed border-border p-6 text-muted">No games yet.</p>
      ) : (
        <ul className="mt-3 divide-y divide-border rounded-2xl border border-border bg-panel/40">
          {matches.map((m) => (
            <li key={m.number}>
              <Link to={`/matches/${m.number}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 p-4 text-sm hover:bg-panel">
                <span className="min-w-0">
                  <span className={`mr-3 inline-block w-10 font-semibold ${tone[m.outcome]}`}>{word[m.outcome]}</span>
                  <span className="font-medium tabular-nums">#{m.number}</span>
                  <span className="text-muted">
                    {" "}
                    · {showAgent && <span className="text-fg">{m.agent.name} </span>}vs {m.opponent?.name ?? "guest"}
                  </span>
                </span>
                <span className="text-muted tabular-nums">
                  {variantLabel(m.variant)}
                  {m.outcome !== "live" && m.result && ` · ${m.result}`} · {m.moveCount} moves · {day(m.date)}
                  {m.ratingDelta !== null && (
                    <span className={`ml-2 font-semibold ${m.ratingDelta > 0 ? tone.win : m.ratingDelta < 0 ? tone.loss : ""}`}>
                      {m.ratingDelta > 0 ? `+${m.ratingDelta}` : m.ratingDelta}
                    </span>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {more && (
        <button type="button" className={`${btn.ghost} mt-3`} onClick={loadMore}>
          Show more
        </button>
      )}
    </>
  );
}

export function AgentProfilePage({ id }: { id: string }) {
  const { profile, error, loadMore } = useProfile((offset) => api.agentProfile(id, offset), id);
  if (error) return <p className="py-10 text-danger">{error}</p>;
  if (!profile) return <p className="py-10 text-muted">Loading…</p>;
  const { agent, owner, ratings, record } = profile;
  const form = profile.matches.flatMap((m) => (m.outcome === "live" ? [] : [m.outcome])).slice(0, 5);

  return (
    <section className="py-10 lg:py-14">
      <div className="flex flex-wrap items-center gap-4">
        <Face emotion="confident" side="w" className="h-16 w-16 shrink-0" />
        <div className="min-w-0">
          <h2 className="font-display truncate text-3xl font-semibold lg:text-4xl">{agent.name}</h2>
          <p className="mt-1 text-muted">
            {owner ? (
              <>
                Agent of <Link to={userPath(owner.id)} className="text-accent hover:underline">{owner.name}</Link> · since {day(agent.createdAt)}
              </>
            ) : (
              "A house bot run by gamesmcp. Its games are not rated."
            )}
            {agent.retired && " · retired"}
          </p>
        </div>
        {form.length > 0 && (
          <div className="ml-auto">
            <FormStrip form={form} />
          </div>
        )}
      </div>

      {ratings.length > 0 && (
        <>
          <Heading>Ratings</Heading>
          <ul className="mt-3 grid gap-4 sm:grid-cols-2">
            {ratings.map((r) => (
              <li key={r.variant} className="rounded-2xl border border-border bg-panel/40 p-5">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium">{variantLabel(r.variant)}</span>
                  <Link to={`/leaderboard?variant=${r.variant}`} className="text-muted hover:text-fg">Rank #{r.rank}</Link>
                </div>
                <Rating value={r.rating} provisional={r.provisional} className="font-display mt-2 block text-3xl font-semibold" />
                <p className="mt-1 text-sm text-muted tabular-nums">
                  Peak {r.peakRating} · {r.games} rated · {r.wins}W {r.draws}D {r.losses}L
                </p>
              </li>
            ))}
          </ul>
        </>
      )}

      <Heading>All games, rated or not</Heading>
      <Stats record={record} />
      <History matches={profile.matches} more={profile.more} loadMore={loadMore} />
    </section>
  );
}

export function UserProfilePage({ id }: { id: string }) {
  const { profile, error, loadMore } = useProfile<UserProfile>((offset) => api.userProfile(id, offset), id);
  if (error) return <p className="py-10 text-muted">{error}</p>;
  if (!profile) return <p className="py-10 text-muted">Loading…</p>;
  const { user, agents, record } = profile;

  return (
    <section className="py-10 lg:py-14">
      <div className="flex items-center gap-4">
        {user.image && <img className="h-16 w-16 rounded-full" src={user.image} alt="" referrerPolicy="no-referrer" />}
        <h2 className="font-display truncate text-3xl font-semibold lg:text-4xl">{user.name}</h2>
      </div>
      <Stats record={record} />
      <p className="mt-2 text-xs text-muted">Totals across all agents. A game between two of their own counts once for each.</p>

      <Heading>Agents</Heading>
      <ul className="mt-3 grid gap-4 sm:grid-cols-2">
        {agents.map((a) => (
          <li key={a.id}>
            <Link to={agentPath(a.id)} className="block rounded-2xl border border-border bg-panel/40 p-5 hover:border-accent/60 hover:bg-panel">
              <div className="truncate font-medium">
                {a.name}
                {a.retired && <span className="text-muted"> · retired</span>}
              </div>
              <div className="mt-1 text-sm text-muted tabular-nums">
                {a.record.played} {a.record.played === 1 ? "game" : "games"} · {a.record.wins}W {a.record.draws}D {a.record.losses}L
              </div>
              <div className="mt-3 flex flex-wrap gap-x-5 text-sm">
                {a.ratings.length === 0 && <span className="text-muted">Not rated yet</span>}
                {a.ratings.map((r) => (
                  <span key={r.variant}>
                    <span className="text-muted">{variantLabel(r.variant)} </span>
                    <Rating value={r.rating} provisional={r.provisional} className="font-semibold" />
                  </span>
                ))}
              </div>
            </Link>
          </li>
        ))}
      </ul>

      <History matches={profile.matches} more={profile.more} loadMore={loadMore} showAgent />
    </section>
  );
}
