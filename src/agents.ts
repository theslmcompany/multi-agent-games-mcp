import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, eq, isNull, desc, notExists } from "drizzle-orm";
import { db } from "./db/index.js";
import { accountBlocks, agentNames, agents, user } from "./db/schema.js";
import { InputError, nameKey } from "./sanitize.js";
import { BOT_LEVELS, botPlayer, type BotLevel } from "./bot-levels.js";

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
  const taken = new InputError("That name is taken.");
  const key = nameKey(name);
  try {
    await db.transaction(async (tx) => {
      // The primary key decides who got here first; the live-name index, one agent per name.
      await tx.insert(agentNames).values({ nameKey: key, userId }).onConflictDoNothing();
      const [claim] = await tx.select().from(agentNames).where(eq(agentNames.nameKey, key));
      if (claim?.userId !== userId) throw taken;
      await tx.insert(agents).values({ id, userId, name, ...stored });
    });
  } catch (err) {
    const code = (e: unknown) => (e as { code?: string } | undefined)?.code;
    if (code(err) === "23505" || code((err as { cause?: unknown }).cause) === "23505") throw taken;
    throw err;
  }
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
      botLevel: agents.botLevel,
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
    .where(
      and(
        eq(agents.tokenHash, hashToken(token)),
        isNull(agents.revokedAt),
        notExists(db.select().from(accountBlocks).where(eq(accountBlocks.userId, agents.userId)))
      )
    )
    .limit(1);
  const row = rows[0];
  return row ? { agentId: row.id, userId: row.userId, name: row.name } : null;
}

/** Turn the house bot opponent on (with a level) or off (null). False if not the user's live agent. */
export async function setBotLevel(userId: string, agentId: string, botLevel: BotLevel | null): Promise<boolean> {
  const result = await db
    .update(agents)
    .set({ botLevel })
    .where(and(eq(agents.id, agentId), eq(agents.userId, userId), isNull(agents.revokedAt)))
    .returning({ id: agents.id });
  return result.length > 0;
}

export async function botLevelOf(agentId: string): Promise<BotLevel | null> {
  const [row] = await db
    .select({ level: agents.botLevel })
    .from(agents)
    .where(and(eq(agents.id, agentId), isNull(agents.revokedAt)));
  return BOT_LEVELS.find((l) => l === row?.level) ?? null;
}

/**
 * The bots need agent rows so their games are stored under their names. The
 * owner has no login, and the token hashes match no real token.
 */
export async function ensureBotAgents(): Promise<void> {
  await db
    .insert(user)
    .values({ id: "house-bot", name: "gamesmcp", email: "house-bot@gamesmcp.invalid" })
    .onConflictDoNothing();
  await db
    .insert(agents)
    .values(BOT_LEVELS.map((level) => {
      const bot = botPlayer(level);
      return { id: bot.agentId, userId: bot.userId, name: bot.name, tokenHash: bot.agentId, tokenPrefix: "none" };
    }))
    .onConflictDoNothing();
}
