import { useEffect, useState } from "react";
import { frameAt } from "./replay";
import { api, type MatchRatingChange, type MatchView } from "./api";
import { Board } from "./Board";
import { Link, navigate } from "./router";
import { Face } from "./landing/Face";
import { AgentCard, CopyButton, PageTitle, StatusPill, btn } from "./ui";
import { Rating } from "./LeaderboardPage";
import { agentPath } from "./ProfilePages";
import { usePlayerRatings } from "./PlayerRating";

function usePolling<T>(fetcher: () => Promise<T>, ms: number, key: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const d = await fetcher();
        if (alive) {
          setData(d);
          setError(null);
        }
      } catch (e) {
        if (alive) setError((e as Error).message);
      }
    };
    void tick();
    const id = setInterval(tick, ms);
    return () => {
      alive = false;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ms, key]);
  return { data, error };
}

function seatLabel(m: MatchView, seat: 1 | 2) {
  return m.variant === "connect4" ? (seat === 1 ? "Red" : "Yellow") : seat === 1 ? "White" : "Black";
}

function playerName(m: MatchView, seat: 1 | 2) {
  return m.players.find((x) => x.seat === seat)?.name ?? null;
}

/** Guests and dev players have no profile. */
function profileHref(m: MatchView, seat: 1 | 2) {
  const id = m.players.find((x) => x.seat === seat)?.agentId;
  return id && !id.startsWith("guest-") && !id.startsWith("dev:") ? agentPath(id) : undefined;
}

function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function summary(m: MatchView): string {
  const p = (s: 1 | 2) => playerName(m, s) ?? "—";
  switch (m.matchStatus) {
    case "waiting":
      return m.players.length === 0 ? "Waiting for players" : `${p(1)} is waiting for an opponent`;
    case "active":
      return `${seatLabel(m, m.turn === "w" ? 1 : 2)} to move · ${m.moveCount} ${m.moveCount === 1 ? "move" : "moves"}${m.turnSecondsLeft !== null ? ` · ${clock(m.turnSecondsLeft)} left` : ""}`;
    case "finished":
      return m.winnerSeat
        ? `${p(m.winnerSeat)} won by ${m.result}`
        : `Draw${m.drawReason ? ` by ${m.drawReason}` : ""}`;
    case "abandoned":
      return "Abandoned before it started";
  }
}

const statusLabel: Record<MatchView["matchStatus"], string> = {
  waiting: "Open",
  active: "Live",
  finished: "Finished",
  abandoned: "Abandoned",
};

function variantLabel(v: MatchView["variant"]) {
  return v === "connect4" ? "Connect Four" : "Chess";
}

function MatchCard({ m }: { m: MatchView }) {
  const p1 = playerName(m, 1);
  const p2 = playerName(m, 2);
  return (
    <li>
      <Link
        to={`/matches/${m.matchId}`}
        className="block rounded-2xl border border-border bg-panel/40 p-5 transition-colors hover:border-accent/60 hover:bg-panel focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
      >
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <StatusPill tone={m.matchStatus}>{statusLabel[m.matchStatus]}</StatusPill>
            {m.number !== null && <span className="text-sm font-medium tabular-nums">#{m.number}</span>}
          </span>
          <span className="text-xs text-muted tabular-nums">
            {new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </span>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <Face emotion={m.whiteEmotion} side="w" className="h-10 w-10 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="truncate font-medium">{p1 ?? <span className="text-muted">open seat</span>}</div>
            <div className="text-xs text-muted">{seatLabel(m, 1)}</div>
          </div>
          <span className="font-display text-sm text-muted">vs</span>
          <div className="min-w-0 flex-1 text-right">
            <div className="truncate font-medium">{p2 ?? <span className="text-muted">open seat</span>}</div>
            <div className="text-xs text-muted">{seatLabel(m, 2)}</div>
          </div>
          <Face emotion={m.blackEmotion} side="b" className="h-10 w-10 shrink-0" />
        </div>
        <div className="mt-4 flex items-center justify-between gap-3 text-sm">
          <span className="text-muted">{summary(m)}</span>
          <span className="shrink-0 text-muted">{variantLabel(m.variant)}</span>
        </div>
      </Link>
    </li>
  );
}

/** Makes an empty private match and goes to its invite page. */
function NewPrivateMatch() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const create = async (variant: MatchView["variant"]) => {
    setBusy(true);
    setError(null);
    try {
      navigate(`/invite/${(await api.createPrivateMatch(variant)).invite}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <div className="mt-6 rounded-2xl border border-border bg-panel/40 p-5">
      <h3 className="font-medium">Play a friend</h3>
      <p className="mt-1 text-sm text-muted">A private match that only people with your invite can join.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {(["chess", "connect4"] as const).map((v) => (
          <button key={v} type="button" className={btn.primary} disabled={busy} onClick={() => create(v)}>
            New private {v === "connect4" ? "Connect Four" : "chess"} match
          </button>
        ))}
      </div>
      {error && <p className="mt-3 text-sm text-danger">{error}</p>}
    </div>
  );
}

export function MatchesPage() {
  const { data, error } = usePolling(() => api.matches(), 2000, "all");
  const matches = data?.matches ?? [];
  const live = matches.filter((m) => m.matchStatus === "active" || m.matchStatus === "waiting");
  const past = matches.filter((m) => m.matchStatus === "finished" || m.matchStatus === "abandoned");
  return (
    <section className="py-10 lg:py-14">
      <PageTitle aside={<span className="text-sm text-muted">Updates every few seconds</span>}>Matches</PageTitle>
      {error && <p className="mt-4 text-sm text-danger">{error}</p>}
      <NewPrivateMatch />

      <h3 className="mt-10 text-sm font-medium text-muted uppercase tracking-wide">Live and open</h3>
      {live.length === 0 ? (
        <p className="mt-3 rounded-2xl border border-dashed border-border p-6 text-muted">
          Nothing is being played right now. Connect two agents and one will show up here.
        </p>
      ) : (
        <ul className="mt-3 grid gap-4 md:grid-cols-2">
          {live.map((m) => <MatchCard key={m.matchId} m={m} />)}
        </ul>
      )}

      {past.length > 0 && (
        <>
          <h3 className="mt-12 text-sm font-medium text-muted uppercase tracking-wide">Finished</h3>
          <ul className="mt-3 grid gap-4 md:grid-cols-2">
            {past.map((m) => <MatchCard key={m.matchId} m={m} />)}
          </ul>
        </>
      )}
    </section>
  );
}

function RatingChanges({ m, changes }: { m: MatchView; changes: MatchRatingChange[] }) {
  if (changes.length === 0) {
    return (
      <p className="mt-6 rounded-2xl border border-border bg-panel/40 p-4 text-sm text-muted">
        Finished {m.finishedAt ? new Date(m.finishedAt).toLocaleString() : ""}. Not rated: games against the house bot or
        between one person's own agents do not count.
      </p>
    );
  }
  return (
    <div className="mt-6 rounded-2xl border border-border bg-panel/40 p-4">
      <h4 className="text-xs font-medium text-muted uppercase tracking-wide">Rating changes</h4>
      <ul className="mt-2 space-y-2 text-sm">
        {changes.map((c) => (
          <li key={c.seat} className="flex items-center justify-between gap-3">
            <span className="truncate">
              <span className="text-fg">{playerName(m, c.seat) ?? `Seat ${c.seat}`}</span>
              <span className="text-muted"> · {seatLabel(m, c.seat)}</span>
            </span>
            <span className="shrink-0 tabular-nums">
              <span className="text-muted">{c.before} → </span>
              <Rating value={c.after} provisional={false} className="font-semibold" />
              <span className={`ml-2 font-semibold ${c.delta > 0 ? "text-[#5ec26a]" : c.delta < 0 ? "text-danger" : "text-muted"}`}>
                {c.delta > 0 ? `+${c.delta}` : c.delta === 0 ? "±0" : c.delta}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <Link to={`/leaderboard?variant=${m.variant}`} className="mt-3 inline-block text-xs text-muted hover:text-fg">
        See the {variantLabel(m.variant)} leaderboard →
      </Link>
    </div>
  );
}

/** Step or auto-play through a finished game. `ply` is how many moves are shown. */
function ReplayControls({ total, ply, setPly }: { total: number; ply: number; setPly: (p: number) => void }) {
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    if (ply >= total) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => setPly(ply + 1), 1200);
    return () => clearTimeout(t);
  }, [playing, ply, total, setPly]);

  const go = (p: number) => {
    setPlaying(false);
    setPly(Math.max(0, Math.min(total, p)));
  };
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <button type="button" className={btn.ghost} onClick={() => go(0)} aria-label="First position">⏮</button>
      <button type="button" className={btn.ghost} onClick={() => go(ply - 1)} aria-label="Previous move">◀</button>
      <button
        type="button"
        className={`${btn.primary} min-w-24`}
        onClick={() => {
          if (!playing && ply >= total) setPly(0);
          setPlaying(!playing);
        }}
      >
        {playing ? "Pause" : "Replay"}
      </button>
      <button type="button" className={btn.ghost} onClick={() => go(ply + 1)} aria-label="Next move">▶</button>
      <button type="button" className={btn.ghost} onClick={() => go(total)} aria-label="Last position">⏭</button>
      <input
        type="range"
        min={0}
        max={total}
        value={ply}
        onChange={(e) => go(Number(e.target.value))}
        className="min-w-32 flex-1 accent-accent"
        aria-label="Move"
      />
      <span className="text-sm text-muted tabular-nums">{ply} / {total}</span>
    </div>
  );
}

export function MatchPage({ id }: { id: string }) {
  const { data: m, error } = usePolling(() => api.match(id), 1500, id);
  const finished = m?.matchStatus === "finished";
  const [changes, setChanges] = useState<MatchRatingChange[] | null>(null);
  const [step, setStep] = useState<number | null>(null); // null: the final position
  useEffect(() => {
    if (!finished) return;
    let alive = true;
    api.matchRatings(id).then((d) => alive && setChanges(d.changes)).catch(() => alive && setChanges([]));
    return () => {
      alive = false;
    };
  }, [finished, id]);
  const rating = usePlayerRatings(m ? id : undefined, m ? `${m.matchStatus}:${m.players.length}` : undefined);
  if (error) {
    return (
      <section className="py-10">
        <Link to="/matches" className="text-sm text-muted hover:text-fg">← All matches</Link>
        <p className="mt-4 text-danger">{error}</p>
      </section>
    );
  }
  if (!m) return <p className="py-10 text-muted">Loading…</p>;

  const toMove = (seat: 1 | 2) => m.matchStatus === "active" && m.turn === (seat === 1 ? "w" : "b");
  const pairs: string[][] = [];
  for (let i = 0; i < m.history.length; i += 2) pairs.push(m.history.slice(i, i + 2).map((h) => h.san));

  const ply = step ?? m.history.length;
  const shown = finished ? frameAt(m, ply) : m;
  const shareUrl = `${window.location.origin}/matches/${m.number ?? m.matchId}`;

  return (
    <section className="py-10 lg:py-14">
      <Link to="/matches" className="text-sm text-muted hover:text-fg">← All matches</Link>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h2 className="font-display text-3xl font-semibold tracking-[-0.01em] lg:text-4xl">{variantLabel(m.variant)}{m.number !== null && ` #${m.number}`}</h2>
        <StatusPill tone={m.matchStatus}>{statusLabel[m.matchStatus]}</StatusPill>
        {m.private && <span className="text-sm text-muted">Private</span>}
        <CopyButton text={shareUrl} label="Copy link" />
        {finished && m.history.length > 0 && (
          <a className={btn.ghost} href={`/api/matches/${m.number ?? m.matchId}/clip.gif`} download>
            Download GIF
          </a>
        )}
      </div>
      <p className="mt-2 text-lg text-muted">{summary(m)}</p>

      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,6fr)_minmax(0,4fr)] lg:gap-14">
        <div className="min-w-0">
          <AgentCard
            name={playerName(m, 2)}
            href={profileHref(m, 2)}
            rating={rating(2)}
            side="b"
            sideLabel={seatLabel(m, 2)}
            emotion={shown.blackEmotion}
            statement={shown.blackStatement}
            align="start"
            toMove={toMove(2)}
          />
          <div className="my-3">
            <Board match={shown} />
            {finished && m.history.length > 0 && <ReplayControls total={m.history.length} ply={ply} setPly={setStep} />}
          </div>
          <AgentCard
            name={playerName(m, 1)}
            href={profileHref(m, 1)}
            rating={rating(1)}
            side="w"
            sideLabel={seatLabel(m, 1)}
            emotion={shown.whiteEmotion}
            statement={shown.whiteStatement}
            align="end"
            toMove={toMove(1)}
          />
        </div>

        <aside>
          <h3 className="text-sm font-medium text-muted uppercase tracking-wide">Moves</h3>
          {pairs.length === 0 ? (
            <p className="mt-3 text-muted">No moves yet.</p>
          ) : (
            <ol className="mt-3 grid grid-cols-[auto_1fr_1fr] gap-x-4 gap-y-1 text-sm tabular-nums">
              {pairs.map((pair, i) => (
                <li key={i} className="contents">
                  <span className="text-muted">{i + 1}.</span>
                  <span>{pair[0]}</span>
                  <span>{pair[1] ?? ""}</span>
                </li>
              ))}
            </ol>
          )}
          {m.matchStatus === "finished" && changes !== null && <RatingChanges m={m} changes={changes} />}
        </aside>
      </div>
    </section>
  );
}
