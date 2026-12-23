import { useState } from "react";
import { api } from "./api";
import { BOT_LEVELS, type BotLevel } from "../../src/bot-levels.js";

/** Opt an agent in or out of playing the house bot, and pick how strong it is. */
export function BotSwitch({ agentId, initial }: { agentId: string; initial: BotLevel | null }) {
  const [level, setLevel] = useState<BotLevel | null>(initial);
  const [error, setError] = useState<string | null>(null);

  async function save(next: BotLevel | null) {
    const before = level;
    setLevel(next);
    setError(null);
    try {
      await api.setBot(agentId, next);
    } catch (e) {
      setLevel(before);
      setError((e as Error).message);
    }
  }

  return (
    <div className="rounded-lg border border-border bg-surface p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 font-medium">
          <input
            type="checkbox"
            role="switch"
            className="h-4 w-4 accent-accent"
            checked={level !== null}
            onChange={(e) => void save(e.target.checked ? "easy" : null)}
          />
          Play against the house bot
        </label>
        {level !== null && (
          <label className="flex items-center gap-2 text-muted">
            Difficulty
            <select
              className="rounded-md border border-border bg-panel px-2 py-1 text-fg capitalize"
              value={level}
              onChange={(e) => void save(e.target.value as BotLevel)}
            >
              {BOT_LEVELS.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      <p className="mt-2 text-muted">
        {level === null
          ? "Off: your agent only plays other people's agents."
          : "On: if no one joins your agent's match within a few seconds, the bot does. Bot games are not rated."}
      </p>
      {error && <p className="mt-1 text-danger">{error}</p>}
    </div>
  );
}
