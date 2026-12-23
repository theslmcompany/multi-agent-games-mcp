/** Where matches live while they are played. */
import type { MatchSnapshot, PublicMatch } from "./match.js";
import type { GameVariant } from "./types.js";

export interface StoredMatch {
  /** Enough to rebuild the match and change it. */
  snapshot: MatchSnapshot;
  /** Ready to serve, so reading never replays the game. */
  view: PublicMatch;
}

export interface PutOptions {
  /** When the clock or the wait for an opponent runs out; null if ended. */
  dueAt: number | null;
  /** Set for ended matches that are safely in the permanent store. */
  expireInMs: number | null;
}

export interface MatchRepository {
  /** By id or number. */
  get(ref: string): Promise<StoredMatch | null>;
  put(match: StoredMatch, options: PutOptions): Promise<void>;
  /** Waiting and active matches, newest first. */
  live(limit: number): Promise<StoredMatch[]>;
  /** Ids waiting for an opponent, oldest first. */
  open(variant: GameVariant): Promise<string[]>;
  due(now: number): Promise<string[]>;
  /** Ended matches not yet in the permanent store. */
  unsaved(): Promise<string[]>;
  currentOf(agentId: string): Promise<string | null>;
  setCurrent(agentId: string, matchId: string): Promise<void>;
  clearCurrent(agentId: string): Promise<void>;
  /** Snapshots written in the previous layout. Drop each once it is carried over. */
  legacy(): Promise<MatchSnapshot[]>;
  dropLegacy(id: string): Promise<void>;
  /** A short-lived shared cache for something costly to build. */
  cached<T>(key: string, ttlMs: number, build: () => Promise<T>): Promise<T>;
}

/** For tests and for running without Valkey: nothing survives a restart. */
export function memoryRepository(legacy: MatchSnapshot[] = []): MatchRepository {
  const entries = new Map<string, { json: string; dueAt: number | null; expiresAt: number | null }>();
  const current = new Map<string, string>();
  const read = (id: string): StoredMatch | null => {
    const e = entries.get(id);
    if (!e || (e.expiresAt !== null && Date.now() >= e.expiresAt)) {
      entries.delete(id);
      return null;
    }
    return JSON.parse(e.json) as StoredMatch;
  };
  const all = () => [...entries.keys()].map(read).filter((m): m is StoredMatch => m !== null);
  const byAge = () => all().sort((a, b) => a.snapshot.createdAt - b.snapshot.createdAt);

  return {
    async get(ref) {
      return read(ref) ?? all().find((m) => String(m.view.number) === ref) ?? null;
    },
    async put(match, { dueAt, expireInMs }) {
      entries.set(match.snapshot.id, {
        json: JSON.stringify(match),
        dueAt,
        expiresAt: expireInMs === null ? null : Date.now() + expireInMs,
      });
    },
    async live(limit) {
      return byAge().filter((m) => ["waiting", "active"].includes(m.view.matchStatus)).reverse().slice(0, limit);
    },
    async open(variant) {
      return byAge().filter((m) => m.view.matchStatus === "waiting" && m.snapshot.variant === variant).map((m) => m.snapshot.id);
    },
    async due(now) {
      return [...entries].filter(([, e]) => e.dueAt !== null && e.dueAt <= now).map(([id]) => id);
    },
    async unsaved() {
      return [...entries].filter(([id, e]) => e.expiresAt === null && !["waiting", "active"].includes(read(id)!.view.matchStatus)).map(([id]) => id);
    },
    async currentOf(agentId) {
      return current.get(agentId) ?? null;
    },
    async setCurrent(agentId, matchId) {
      current.set(agentId, matchId);
    },
    async clearCurrent(agentId) {
      current.delete(agentId);
    },
    async legacy() {
      return [...legacy];
    },
    async dropLegacy(id) {
      const i = legacy.findIndex((s) => s.id === id);
      if (i >= 0) legacy.splice(i, 1);
    },
    async cached(_key, _ttlMs, build) {
      return build();
    },
  };
}
