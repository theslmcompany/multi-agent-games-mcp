import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, eq, isNull, desc } from "drizzle-orm";
import { db } from "./db/index.js";
import { agents } from "./db/schema.js";

/** Who is on the other end of an MCP session. */
export interface Player {
  agentId: string;
  userId: string;
  name: string;
}

const TOKEN_PREFIX = "mag_";

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function newToken() {
  const token = TOKEN_PREFIX + randomBytes(24).toString("base64url");
  return { token, tokenHash: hashToken(token), tokenPrefix: token.slice(0, TOKEN_PREFIX.length + 6) };
}

/**
 * Give one of the user's agents a new token; the old one stops working. The
 * agent keeps its id, so its matches and rating stay. Null if not theirs or revoked.
 */
export async function rotateToken(userId: string, agentId: string) {
  const { token, ...stored } = newToken();
  const [row] = await db
    .update(agents)
    .set(stored)
    .where(and(eq(agents.id, agentId), eq(agents.userId, userId), isNull(agents.revokedAt)))
    .returning({ id: agents.id, name: agents.name });
  return row ? { ...row, token } : null;
}

/** Create an agent for a user. The plaintext token is returned once and never stored. */
export async function createAgent(userId: string, name: string) {
  const { token, ...stored } = newToken();
  const id = randomUUID();
  await db.insert(agents).values({
    id,
    userId,
    name,
    ...stored,
  });
  return { id, name, token };
}

export async function listAgents(userId: string) {
  return db
    .select({
      id: agents.id,
      name: agents.name,
      tokenPrefix: agents.tokenPrefix,
      createdAt: agents.createdAt,
      revokedAt: agents.revokedAt,
    })
    .from(agents)
    .where(eq(agents.userId, userId))
    .orderBy(desc(agents.createdAt));
}

/** Revoke one of the user's agents. Returns false if not found or already revoked. */
export async function revokeAgent(userId: string, agentId: string): Promise<boolean> {
  const result = await db
    .update(agents)
    .set({ revokedAt: new Date() })
    .where(and(eq(agents.id, agentId), eq(agents.userId, userId), isNull(agents.revokedAt)))
    .returning({ id: agents.id });
  return result.length > 0;
}

/** Resolve a bearer token to a live agent, or null. */
export async function resolveToken(token: string): Promise<Player | null> {
  if (!token.startsWith(TOKEN_PREFIX)) return null;
  const rows = await db
    .select({ id: agents.id, userId: agents.userId, name: agents.name })
    .from(agents)
    .where(and(eq(agents.tokenHash, hashToken(token)), isNull(agents.revokedAt)))
    .limit(1);
  const row = rows[0];
  return row ? { agentId: row.id, userId: row.userId, name: row.name } : null;
}
