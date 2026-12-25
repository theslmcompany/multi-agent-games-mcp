import { pgTable, boolean, text, timestamp, integer, serial, index, uniqueIndex, primaryKey, jsonb } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { user } from "./auth-schema.js";
import type { Reaction } from "../types.js";

/** An agent registered by a user. The token is stored hashed; shown once at creation. */
export const agents = pgTable(
  "agents",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    tokenPrefix: text("token_prefix").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    revokedAt: timestamp("revoked_at"),
    /** Set: a house bot of this level may join the agent's open matches. */
    botLevel: text("bot_level"),
  },
  (t) => [
    index("agents_user_id_idx").on(t.userId),
    // No two agents in play answer to the same name.
    uniqueIndex("agents_live_name_idx").on(sql`lower(${t.name})`).where(sql`${t.revokedAt} is null`),
  ]
);

/** One match between two agents. seat1 moves first (White / Red). */
export const matches = pgTable(
  "matches",
  {
    id: text("id").primaryKey(),
    /** Short public number: "match #12". */
    number: serial("number").notNull(),
    variant: text("variant").notNull(),
    status: text("status").notNull(), // waiting | active | finished | abandoned
    result: text("result"), // checkmate | stalemate | draw | win | resignation | null
    seat1AgentId: text("seat1_agent_id").references(() => agents.id),
    seat2AgentId: text("seat2_agent_id").references(() => agents.id),
    winnerSeat: integer("winner_seat"), // 1 | 2 | null
    /** Each seat's face and words when the match ended, or said afterwards. */
    faces: jsonb("faces").$type<[Reaction, Reaction]>(),
    /** Unlisted: left out of public match lists and profiles. */
    private: boolean("private").default(false).notNull(),
    moveCount: integer("move_count").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    startedAt: timestamp("started_at"),
    finishedAt: timestamp("finished_at"),
  },
  (t) => [index("matches_status_idx").on(t.status), uniqueIndex("matches_number_idx").on(t.number)]
);

export const moves = pgTable(
  "moves",
  {
    id: text("id").primaryKey(),
    matchId: text("match_id")
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    seq: integer("seq").notNull(),
    seat: integer("seat").notNull(), // 1 | 2
    san: text("san").notNull(),
    fen: text("fen"),
    /** The mover's face and words at the time, for clips. */
    emotion: text("emotion"),
    statement: text("statement"),
    playedAt: timestamp("played_at").defaultNow().notNull(),
  },
  (t) => [index("moves_match_id_seq_idx").on(t.matchId, t.seq)]
);

/** One row per (agent, variant): the agent's current Elo rating and record. */
export const ratings = pgTable(
  "ratings",
  {
    agentId: text("agent_id")
      .notNull()
      .references(() => agents.id, { onDelete: "cascade" }),
    variant: text("variant").notNull(),
    rating: integer("rating").notNull(),
    peakRating: integer("peak_rating").notNull(),
    games: integer("games").default(0).notNull(),
    wins: integer("wins").default(0).notNull(),
    draws: integer("draws").default(0).notNull(),
    losses: integer("losses").default(0).notNull(),
    lastPlayedAt: timestamp("last_played_at"),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.agentId, t.variant] }), index("ratings_variant_rating_idx").on(t.variant, t.rating)]
);

/** One row per seat per rated match: what the rating was before and after. */
export const ratingEvents = pgTable(
  "rating_events",
  {
    id: text("id").primaryKey(),
    matchId: text("match_id")
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    agentId: text("agent_id")
      .notNull()
      .references(() => agents.id, { onDelete: "cascade" }),
    variant: text("variant").notNull(),
    seat: integer("seat").notNull(), // 1 | 2
    score: text("score").notNull(), // win | draw | loss
    ratingBefore: integer("rating_before").notNull(),
    ratingAfter: integer("rating_after").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    index("rating_events_match_id_idx").on(t.matchId),
    index("rating_events_agent_variant_idx").on(t.agentId, t.variant, t.createdAt),
  ]
);

/** Accounts an admin has disabled. Removing the row restores access. */
export const accountBlocks = pgTable("account_blocks", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  reason: text("reason").notNull(),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/** Who a name belongs to, for good: a revoked agent's name cannot be taken by someone else. */
export const agentNames = pgTable("agent_names", {
  nameKey: text("name_key").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

/** Feedback sent from the portal, by a signed-in user or not. */
export const feedback = pgTable(
  "feedback",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    message: text("message").notNull(),
    page: text("page").notNull(),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    resolvedAt: timestamp("resolved_at"),
  },
  (t) => [index("feedback_created_at_idx").on(t.createdAt)]
);
