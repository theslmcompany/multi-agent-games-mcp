import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { env } from "../env.js";
import * as schema from "./schema.js";

export const pool = new pg.Pool({ connectionString: env.databaseUrl });

// An idle client dropped by the server (restart, failover) emits "error" on
// the pool; without a listener Node treats it as uncaught and exits. Log and
// carry on — the next query gets a fresh connection, and /health reports it.
pool.on("error", (err) => {
  console.error("postgres pool error:", err.message);
});

export const db = drizzle(pool, { schema });
export type Db = typeof db;
