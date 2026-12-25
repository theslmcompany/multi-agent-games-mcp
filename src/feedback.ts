/** Feedback people send from the portal. Listing and resolving are for admins only. */
import { randomUUID } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { ADMIN_PAGE_SIZE } from "./admin.js";
import { db } from "./db/index.js";
import { feedback, user } from "./db/schema.js";

export async function addFeedback(entry: { userId: string | null; message: string; page: string; userAgent: string | null }) {
  await db.insert(feedback).values({ id: randomUUID(), ...entry });
}

export async function listFeedback(offset: number) {
  const rows = await db
    .select({
      id: feedback.id,
      message: feedback.message,
      page: feedback.page,
      userAgent: feedback.userAgent,
      createdAt: feedback.createdAt,
      resolvedAt: feedback.resolvedAt,
      userId: feedback.userId,
      userName: user.name,
      userEmail: user.email,
    })
    .from(feedback)
    .leftJoin(user, eq(user.id, feedback.userId))
    .orderBy(desc(feedback.createdAt), desc(feedback.id))
    .limit(ADMIN_PAGE_SIZE + 1)
    .offset(offset);
  return {
    more: rows.length > ADMIN_PAGE_SIZE,
    items: rows.slice(0, ADMIN_PAGE_SIZE).map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
      resolvedAt: r.resolvedAt?.toISOString() ?? null,
    })),
  };
}

/** False if there is no such feedback. */
export async function setResolved(id: string, resolved: boolean): Promise<boolean> {
  const rows = await db
    .update(feedback)
    .set({ resolvedAt: resolved ? new Date() : null })
    .where(eq(feedback.id, id))
    .returning({ id: feedback.id });
  return rows.length > 0;
}

export type FeedbackList = Awaited<ReturnType<typeof listFeedback>>;
