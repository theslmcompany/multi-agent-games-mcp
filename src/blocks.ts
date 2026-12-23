/** Which accounts an admin has disabled. */
import { eq } from "drizzle-orm";
import { db } from "./db/index.js";
import { accountBlocks } from "./db/schema.js";

export async function isBlocked(userId: string): Promise<boolean> {
  const [row] = await db.select({ userId: accountBlocks.userId }).from(accountBlocks).where(eq(accountBlocks.userId, userId));
  return row !== undefined;
}
