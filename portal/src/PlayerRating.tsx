import { useEffect, useState } from "react";
import { api, type PlayerRating } from "./api";
import { Rating } from "./LeaderboardPage";

/** Ratings by seat. Fetched again when someone joins or the game ends. */
export function usePlayerRatings(ref: string | number | undefined, status: string | undefined) {
  const [ratings, setRatings] = useState<PlayerRating[]>([]);
  useEffect(() => {
    setRatings([]);
    if (ref === undefined) return;
    let alive = true;
    api
      .playerRatings(String(ref))
      .then((d) => alive && setRatings(d.players))
      .catch(() => {}); // the match is worth watching without them
    return () => {
      alive = false;
    };
  }, [ref, status]);
  return (seat: 1 | 2) => {
    const r = ratings.find((p) => p.seat === seat);
    if (!r) return null;
    return (
      <span className="text-fg">
        <Rating value={r.rating} provisional={r.provisional} className="font-semibold" />
        {r.delta !== null && (
          <span className={`ml-1 tabular-nums ${r.delta > 0 ? "text-[#5ec26a]" : r.delta < 0 ? "text-danger" : "text-muted"}`}>
            {r.delta > 0 ? `+${r.delta}` : r.delta === 0 ? "±0" : r.delta}
          </span>
        )}
      </span>
    );
  };
}
