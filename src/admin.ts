/** What an admin sees and does. Every route using this must check the caller first. */
import { and, count, desc, eq, ilike, inArray, isNotNull, ne, or, sql } from "drizzle-orm";
import { db } from "./db/index.js";
import { accountBlocks, agents, session, user } from "./db/schema.js";
import { leaderboard } from "./leaderboard.js";
import { userProfile } from "./profile.js";
import { GAME_VARIANTS } from "./types.js";

export const ADMIN_PAGE_SIZE = 50;

/** Users who have signed in from an address one of these users has also used. */
async function sharingAddresses(userIds: string[]) {
  if (userIds.length === 0) return [];
  const mine = db
    .selectDistinct({ userId: session.userId, ip: session.ipAddress })
    .from(session)
    .where(and(inArray(session.userId, userIds), isNotNull(session.ipAddress), ne(session.ipAddress, "")))
    .as("mine");
  return db
    .selectDistinct({ userId: mine.userId, otherId: user.id, otherName: user.name, otherEmail: user.email })
    .from(mine)
    .innerJoin(session, and(eq(session.ipAddress, mine.ip), ne(session.userId, mine.userId)))
    .innerJoin(user, eq(user.id, session.userId));
}

export async function adminUsers(search: string, offset: number) {
  // % and _ are wildcards to LIKE; a search for them means the characters.
  const like = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      createdAt: user.createdAt,
      disabledAt: accountBlocks.createdAt,
    })
    .from(user)
    .leftJoin(accountBlocks, eq(accountBlocks.userId, user.id))
    .where(and(ne(user.id, "house-bot"), search ? or(ilike(user.name, like), ilike(user.email, like)) : undefined))
    .orderBy(desc(user.createdAt))
    .limit(ADMIN_PAGE_SIZE + 1)
    .offset(offset);
  const page = rows.slice(0, ADMIN_PAGE_SIZE);
  const ids = page.map((u) => u.id);

  const owned = ids.length ? await db.select({ id: agents.id, userId: agents.userId }).from(agents).where(inArray(agents.userId, ids)) : [];
  const played = ids.length
    ? await db.execute<{ user_id: string; games: number }>(sql`
        select a.user_id, count(distinct m.id)::int as games
        from agents a join matches m on a.id in (m.seat1_agent_id, m.seat2_agent_id)
        where m.status = 'finished' and a.user_id in ${ids}
        group by a.user_id`)
    : { rows: [] };
  const boards = await Promise.all(GAME_VARIANTS.map(async (v) => [v, await leaderboard(v, 500)] as const));
  const shared = await sharingAddresses(ids);

  return {
    more: rows.length > ADMIN_PAGE_SIZE,
    users: page.map((u) => {
      const mine = new Set(owned.filter((a) => a.userId === u.id).map((a) => a.id));
      return {
        ...u,
        createdAt: u.createdAt.toISOString(),
        disabledAt: u.disabledAt?.toISOString() ?? null,
        agents: mine.size,
        games: played.rows.find((p) => p.user_id === u.id)?.games ?? 0,
        // The user's highest-placed agent in each game.
        best: boards.flatMap(([variant, board]) => {
          const top = board.find((r) => mine.has(r.agentId));
          return top ? [{ variant, rank: top.rank, rating: top.rating }] : [];
        }),
        sharedWith: shared.filter((s) => s.userId === u.id).length,
      };
    }),
  };
}

export async function adminUser(id: string, offset = 0) {
  const [row] = await db
    .select({ id: user.id, name: user.name, email: user.email, emailVerified: user.emailVerified, createdAt: user.createdAt })
    .from(user)
    .where(eq(user.id, id));
  if (!row || id === "house-bot") return null;
  const [block] = await db.select().from(accountBlocks).where(eq(accountBlocks.userId, id));
  const sessions = await db
    .select({ ip: session.ipAddress, userAgent: session.userAgent, at: session.updatedAt })
    .from(session)
    .where(eq(session.userId, id))
    .orderBy(desc(session.updatedAt))
    .limit(20);
  const [agentCount] = await db.select({ n: count() }).from(agents).where(eq(agents.userId, id));
  return {
    user: { ...row, createdAt: row.createdAt.toISOString() },
    disabled: block ? { at: block.createdAt.toISOString(), reason: block.reason } : null,
    sessions: sessions.map((s) => ({ ...s, at: s.at.toISOString() })),
    sharedWith: (await sharingAddresses([id])).map((s) => ({ id: s.otherId, name: s.otherName, email: s.otherEmail })),
    activity: agentCount!.n ? await userProfile(id, offset, { includeDisabled: true }) : null,
  };
}

/**
 * Disable or enable an account. Disabling also ends its sign-ins (the rows are
 * kept, so the addresses stay visible). Returns its agent ids so
 * the caller can end what they are doing, or null for an unknown user.
 */
export async function setDisabled(userId: string, adminId: string, disabled: boolean, reason: string): Promise<string[] | null> {
  const [found] = await db.select({ id: user.id }).from(user).where(eq(user.id, userId));
  if (!found || userId === "house-bot") return null;
  if (disabled) {
    await db
      .insert(accountBlocks)
      .values({ userId, reason, createdBy: adminId })
      .onConflictDoUpdate({ target: accountBlocks.userId, set: { reason } });
    // No cookie matches the new token, so the sign-in is over; the row survives.
    await db.update(session).set({ token: sql`'revoked:' || ${session.id}` }).where(eq(session.userId, userId));
  } else {
    await db.delete(accountBlocks).where(eq(accountBlocks.userId, userId));
  }
  const own = await db.select({ id: agents.id }).from(agents).where(eq(agents.userId, userId));
  return own.map((a) => a.id);
}

export type AdminUsers = Awaited<ReturnType<typeof adminUsers>>;
export type AdminUser = NonNullable<Awaited<ReturnType<typeof adminUser>>>;
