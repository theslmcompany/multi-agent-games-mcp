import { Redis } from "iovalkey";
import type { MatchRepository, StoredMatch } from "./match-repo.js";
import type { MatchSnapshot } from "./match.js";

// mag:match:<id>      StoredMatch JSON
// mag:number:<n>      id
// mag:live            ids by creation time
// mag:open:<variant>  ids by creation time
// mag:due             ids by deadline
// mag:unsaved         ended ids not yet in Postgres
// mag:current         agent id -> match id
const LEGACY = "mag:live-matches";

export async function valkeyRepository(url: string): Promise<MatchRepository & { close(): Promise<void> }> {
  // No offline queue: while Valkey is down a request fails at once instead of piling up.
  const client = new Redis(url, { lazyConnect: true, enableOfflineQueue: false, maxRetriesPerRequest: 1 });
  client.on("error", (err: Error) => console.error("valkey error:", err.message));
  await client.connect();

  const load = async (ids: string[]): Promise<StoredMatch[]> => {
    if (ids.length === 0) return [];
    const values = await client.mget(ids.map((id) => `mag:match:${id}`));
    return values.filter((v): v is string => v !== null).map((v) => JSON.parse(v) as StoredMatch);
  };
  const exec = async (tx: ReturnType<typeof client.multi>) => {
    const results = await tx.exec();
    const failed = results?.find(([err]) => err);
    if (!results || failed) throw failed?.[0] ?? new Error("Valkey transaction aborted.");
  };

  return {
    async get(ref) {
      const id = /^\d{1,9}$/.test(ref) ? await client.get(`mag:number:${ref}`) : ref;
      return id ? ((await load([id]))[0] ?? null) : null;
    },
    async put(match, { dueAt, expireInMs }) {
      const { id, variant, createdAt } = match.snapshot;
      const status = match.view.matchStatus;
      const live = status === "waiting" || status === "active";
      const tx = client.multi();
      const ttl = expireInMs === null ? null : Math.max(1, Math.round(expireInMs));
      if (ttl) tx.set(`mag:match:${id}`, JSON.stringify(match), "PX", ttl);
      else tx.set(`mag:match:${id}`, JSON.stringify(match));
      if (match.view.number !== null) {
        if (ttl) tx.set(`mag:number:${match.view.number}`, id, "PX", ttl);
        else tx.set(`mag:number:${match.view.number}`, id);
      }
      if (live) tx.zadd("mag:live", createdAt, id);
      else tx.zrem("mag:live", id);
      if (status === "waiting") tx.zadd(`mag:open:${variant}`, createdAt, id);
      else tx.zrem(`mag:open:${variant}`, id);
      if (dueAt !== null) tx.zadd("mag:due", dueAt, id);
      else tx.zrem("mag:due", id);
      if (!live && !ttl) tx.sadd("mag:unsaved", id);
      else tx.srem("mag:unsaved", id);
      await exec(tx);
    },
    async live(limit) {
      return load(await client.zrevrange("mag:live", 0, Math.min(limit, 1_000_000) - 1));
    },
    open: (variant) => client.zrange(`mag:open:${variant}`, 0, 99),
    due: (now) => client.zrangebyscore("mag:due", "-inf", now, "LIMIT", 0, 500),
    unsaved: () => client.smembers("mag:unsaved"),
    currentOf: (agentId) => client.hget("mag:current", agentId),
    async setCurrent(agentId, matchId) {
      await client.hset("mag:current", agentId, matchId);
    },
    async clearCurrent(agentId) {
      await client.hdel("mag:current", agentId);
    },
    async legacy() {
      return Object.values(await client.hgetall(LEGACY)).map((json) => JSON.parse(json) as MatchSnapshot);
    },
    async dropLegacy(id) {
      await client.hdel(LEGACY, id);
    },
    async cached(key, ttlMs, build) {
      const hit = await client.get(`mag:cache:${key}`);
      if (hit !== null) return JSON.parse(hit);
      const value = await build();
      await client.set(`mag:cache:${key}`, JSON.stringify(value), "PX", ttlMs);
      return value;
    },
    async close() {
      await client.quit();
    },
  };
}
