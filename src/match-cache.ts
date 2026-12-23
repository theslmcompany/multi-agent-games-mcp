import { Redis } from "iovalkey";
import type { MatchCache, MatchSnapshot } from "./match.js";

/** One hash: match id -> snapshot JSON. */
const KEY = "mag:live-matches";

export async function valkeyMatchCache(url: string): Promise<MatchCache & { close(): Promise<void> }> {
  // No offline queue: while Valkey is down a write fails at once instead of piling up.
  const client = new Redis(url, { lazyConnect: true, enableOfflineQueue: false, maxRetriesPerRequest: 1 });
  client.on("error", (err: Error) => console.error("valkey error:", err.message));
  await client.connect();
  return {
    async save(snapshot) {
      await client.hset(KEY, snapshot.id, JSON.stringify(snapshot));
    },
    async remove(id) {
      await client.hdel(KEY, id);
    },
    async load() {
      return Object.values(await client.hgetall(KEY)).map((json) => JSON.parse(json) as MatchSnapshot);
    },
    async close() {
      await client.quit();
    },
  };
}
