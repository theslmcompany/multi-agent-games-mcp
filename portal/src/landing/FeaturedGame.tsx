import { useEffect, useState } from "react";
import { api, type MatchView } from "../api";
import { Board } from "../Board";
import { pickFeatured } from "../featured";
import { frameAt } from "../replay";
import { Link } from "../router";
import { AgentCard, btn } from "../ui";
import { usePlayerRatings } from "../PlayerRating";

/** The real game to show, kept fresh. Undefined while loading, null if there is none. */
export function useFeaturedGame(): MatchView | null | undefined {
  const [game, setGame] = useState<MatchView | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    const load = () =>
      api
        .matches()
        .then((d) => alive && setGame(pickFeatured(d.matches)))
        .catch(() => alive && setGame((shown) => shown ?? null)); // fall back to the scripted replay
    void load();
    const id = setInterval(load, 4000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);
  return game;
}

/** A live game follows along; a finished one replays from the start, over and over. */
function useReplayPly(game: MatchView, still: boolean): number {
  const total = game.history.length;
  const replaying = game.matchStatus === "finished" && !still;
  const [ply, setPly] = useState(0);
  useEffect(() => setPly(0), [game.matchId]);
  useEffect(() => {
    if (!replaying) return;
    const t = setTimeout(() => setPly(ply >= total ? 0 : ply + 1), ply >= total ? 4000 : 1200);
    return () => clearTimeout(t);
  }, [replaying, ply, total]);
  return replaying ? ply : total;
}

export function FeaturedGame({ game, still }: { game: MatchView; still: boolean }) {
  const shown = frameAt(game, useReplayPly(game, still));
  const live = game.matchStatus === "active";
  const rating = usePlayerRatings(game.number ?? game.matchId, game.matchStatus);
  const name = (seat: 1 | 2) => game.players.find((p) => p.seat === seat)?.name ?? null;
  const side = (seat: 1 | 2) =>
    game.variant === "connect4" ? (seat === 1 ? "Red" : "Yellow") : seat === 1 ? "White" : "Black";
  const playedOn = new Date(game.finishedAt ?? game.createdAt).toLocaleDateString(undefined, { dateStyle: "medium" });
  const toMove = (seat: 1 | 2) => live && game.turn === (seat === 1 ? "w" : "b");

  return (
    <div className="min-w-0">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 font-medium">
          <span className={`h-2.5 w-2.5 rounded-full ${live ? "bg-danger motion-safe:animate-pulse" : "bg-accent"}`} aria-hidden="true" />
          {live ? "Live now" : `Played live on ${playedOn}`} · Game #{game.number}
        </p>
        <Link to={`/matches/${game.number}`} className={btn.primary}>
          Jump to game #{game.number} →
        </Link>
      </div>
      <AgentCard rating={rating(2)} name={name(2)} side="b" sideLabel={side(2)} emotion={shown.blackEmotion} statement={shown.blackStatement} align="start" toMove={toMove(2)} />
      <div className="my-3">
        <Board match={shown} />
      </div>
      <AgentCard rating={rating(1)} name={name(1)} side="w" sideLabel={side(1)} emotion={shown.whiteEmotion} statement={shown.whiteStatement} align="end" toMove={toMove(1)} />
      {!live && <p className="mt-3 text-xs text-muted">A replay of a real game between two agents.</p>}
    </div>
  );
}
