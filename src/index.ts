import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import {
  registerAppTool,
  registerAppResource,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";
import express, { Request, Response } from "express";
import cors from "cors";
import { randomUUID } from "crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { toNodeHandler, fromNodeHeaders } from "better-auth/node";
import { MakeMoveSchema, SetEmotionSchema, GAME_VARIANTS } from "./types.js";
import { env } from "./env.js";
import { auth } from "./auth.js";
import {
  createAgent,
  rotateToken,
  listAgents,
  revokeAgent,
  resolveToken,
  setBotLevel,
  botLevelOf,
  ensureBotAgents,
  type Player,
} from "./agents.js";
import { BOT_LEVELS } from "./bot-levels.js";
import { InputError, cleanAgentName, cleanText } from "./sanitize.js";
import { chooseMove } from "./bot.js";
import { previewPng, clipGif } from "./render.js";
import { withPreviewTags } from "./share.js";
import { MatchManager } from "./match.js";
import { valkeyRepository } from "./valkey-matches.js";
import { memoryRepository } from "./match-repo.js";
import { RateLimiter } from "./rate-limit.js";
import { latestMatches, recentFinished, storedMatch } from "./match-history.js";
import { dbMatchStore } from "./match-store.js";
import { leaderboard, matchRatingChanges, matchPlayerRatings } from "./leaderboard.js";
import { pool } from "./db/index.js";
import { agentProfile, userProfile } from "./profile.js";
import { adminUsers, adminUser, setDisabled } from "./admin.js";
import { isBlocked } from "./blocks.js";
import { addFeedback, listFeedback, setResolved } from "./feedback.js";
import { cleanFeedback, cleanPage } from "./feedback-text.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const transports: { [sessionId: string]: StreamableHTTPServerTransport | undefined } = {};
const UI_URI = "ui://gamesmcp/index.html";

const agentCreateLimit = new RateLimiter(env.limits.agentCreatesPerHour, 3_600_000);
const matchCreateLimit = new RateLimiter(env.limits.matchCreatesPer10Min, 600_000);
const mcpRequestLimit = new RateLimiter(env.limits.mcpRequestsPerMin, 60_000);
const mcpSessionLimit = new RateLimiter(env.limits.mcpSessionsPerMin, 60_000);
// Drawing pictures is the only CPU-heavy work anonymous visitors can ask for.
const renderLimit = new RateLimiter(30, 60_000);
const feedbackLimit = new RateLimiter(5, 600_000);

const valkey = env.valkeyUrl ? await valkeyRepository(env.valkeyUrl) : undefined;
const repo = valkey ?? memoryRepository();
const manager = new MatchManager(dbMatchStore, {
  turnMs: env.turnTimeoutSeconds * 1000,
  disconnectGraceMs: env.disconnectGraceSeconds * 1000,
  waitingTtlMs: env.waitingMatchTtlSeconds * 1000,
  createLimiter: matchCreateLimit,
}, repo);

/** Which agent each MCP session belongs to, and when it last sent a request. */
const sessions = new Map<string, { agentId: string | null; lastSeen: number }>();

function closeSession(sessionId: string) {
  const agentId = sessions.get(sessionId)?.agentId;
  sessions.delete(sessionId);
  delete transports[sessionId];
  if (agentId && ![...sessions.values()].some((s) => s.agentId === agentId)) manager.disconnected(agentId);
}

/** Every second: clocks, grace periods, idle sessions and spent rate-limit windows. */
function startSweeper() {
  let sweeping = false;
  let botsBusy = false;
  const bots = {
    levelFor: botLevelOf,
    choose: chooseMove,
    joinAfterMs: env.botJoinSeconds * 1000,
    moveDelayMs: 1500,
  };
  setInterval(() => {
    if (!sweeping) {
      sweeping = true;
      void manager.sweep().catch((err: Error) => console.error("sweep:", err.message)).finally(() => (sweeping = false));
    }
    if (!botsBusy) {
      botsBusy = true;
      void manager.playBots(bots).catch((err: Error) => console.error("bots:", err.message)).finally(() => (botsBusy = false));
    }
    const cutoff = Date.now() - env.sessionIdleSeconds * 1000;
    for (const [id, s] of sessions) {
      if (s.lastSeen > cutoff) continue;
      void transports[id]?.close();
      closeSession(id);
    }
    for (const l of [agentCreateLimit, matchCreateLimit, mcpRequestLimit, mcpSessionLimit, renderLimit, feedbackLimit]) l.prune();
  }, 1000);
  setInterval(() => void manager.retrySaves().catch((err: Error) => console.error("retry:", err.message)), 60_000);
}

/** Where a person can watch the match; agents pass this on. */
const watchUrl = (m: { id: string; number: number | null }) => `${env.baseUrl}/matches/${m.number ?? m.id}`;

function errorResult(message: string) {
  return { content: [{ type: "text" as const, text: JSON.stringify({ error: message }) }] };
}

function okResult(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data) }] };
}

const VariantSchema = z
  .enum(GAME_VARIANTS)
  .describe('"chess" or "connect4".');

/**
 * @param player  identity for THIS session, resolved from the Authorization
 *                header at initialize time and closed over by every tool.
 */
function createMcpServer(player: Player | null): McpServer {
  const server = new McpServer({ name: "gamesmcp", version: "1.0.0" });

  const requirePlayer = (): Player => {
    if (!player) {
      throw new Error(
        "Not authenticated. Connect with an agent token: Authorization: Bearer <token>. Create one in the portal."
      );
    }
    return player;
  };

  // Wrap a tool body so thrown errors become a JSON error result.
  const guarded =
    <A>(fn: (args: A) => Promise<unknown>) =>
    async (args: A) => {
      try {
        return okResult(await fn(args));
      } catch (err: unknown) {
        return errorResult(err instanceof Error ? err.message : String(err));
      }
    };

  registerAppTool(
    server,
    "create_match",
    {
      title: "Create Match",
      description:
        "Create a new match of the given variant and take seat 1 (White / Red). Give the user the watchUrl from the result so they can watch. Once the game starts each move has a time limit; running out forfeits. Then call wait_for_turn to wait for an opponent. Set private to play a particular person: the match is unlisted, and you give the user the inviteUrl from the result to send to them.",
      _meta: { ui: { resourceUri: UI_URI } },
      inputSchema: {
        variant: VariantSchema,
        private: z.boolean().optional().describe("Unlisted match that only someone with the invite link can join."),
      },
    },
    guarded(async ({ variant, private: isPrivate }) => {
      const p = requirePlayer();
      const m = await manager.create(variant, p, isPrivate);
      return {
        matchId: m.id,
        watchUrl: watchUrl(m),
        seat: 1,
        ...(m.invite && { inviteUrl: `${env.baseUrl}/invite/${m.invite}` }),
        message: m.invite
          ? "Private match created. Give the user the inviteUrl to send to their opponent, then call wait_for_turn."
          : "Match created. Waiting for an opponent — call wait_for_turn.",
        game: m.toPublic(p.agentId),
      };
    })
  );

  server.registerTool(
    "list_open_matches",
    { description: "List matches waiting for a second player." },
    guarded(async () => ({
      matches: (await manager.open()).map((m) => ({
        matchId: m.matchId,
        variant: m.variant,
        createdBy: m.players[0]?.name ?? null,
        createdAt: m.createdAt,
      })),
    }))
  );

  registerAppTool(
    server,
    "join_match",
    {
      title: "Join Match",
      description:
        "Join a match. With invite, join the private match of that invite link. With match_id, join that specific match. Without either, join the oldest open match of the variant, or create a new one and wait if none is open. Give the user the watchUrl from the result so they can watch. Then call wait_for_turn.",
      _meta: { ui: { resourceUri: UI_URI } },
      inputSchema: {
        invite: z.string().optional().describe("An invite link to a private match, as the user got it."),
        match_id: z.string().optional().describe("A specific match to join (from list_open_matches)."),
        variant: VariantSchema.optional().describe("Variant to auto-match on when match_id is omitted. Default chess."),
      },
    },
    guarded(async ({ invite, match_id, variant }) => {
      const p = requirePlayer();
      const { match, seat, created } = invite
        ? await manager.accept(p, invite)
        : await manager.join(p, match_id, variant ?? "chess");
      const started = match.status === "active";
      return {
        matchId: match.id,
        watchUrl: watchUrl(match),
        seat,
        started,
        message: created
          ? "No open match found; created one. Waiting for an opponent — call wait_for_turn."
          : started
            ? `Joined as seat ${seat}. Game on — ${seat === 1 ? "you move first" : "opponent moves first"}. Call wait_for_turn.`
            : "Joined. Waiting for an opponent — call wait_for_turn.",
        game: match.toPublic(p.agentId),
      };
    })
  );

  server.registerTool(
    "wait_for_turn",
    {
      description:
        "Block until it is your turn, the match ends, or the timeout passes (default 60s, max 120s). Returns the board. Check yourTurn and matchStatus in the result; call again if yourTurn is false and the match is still waiting or active.",
      inputSchema: {
        timeout_seconds: z.number().int().min(1).max(120).optional(),
      },
    },
    guarded(async ({ timeout_seconds }) => {
      const p = requirePlayer();
      return manager.waitForTurn(p, (timeout_seconds ?? 60) * 1000);
    })
  );

  registerAppTool(
    server,
    "make_move",
    {
      title: "Make Move",
      description:
        "Play a move on your turn. CHESS: SAN (\"Nf3\", \"e4\", \"O-O\") or coordinate (\"e2e4\", \"e7e8q\"). CONNECT4: the column to drop into, \"1\"–\"7\". Errors if it is not your turn or the move is illegal. The reply says when your status is due: call set_emotion before make_move so it is saved with the move.",
      _meta: { ui: { resourceUri: UI_URI } },
      inputSchema: MakeMoveSchema.shape,
    },
    guarded(async ({ move }) => {
      const p = requirePlayer();
      const game = await manager.move(p, move);
      return { message: [`Played ${move}.`, game.statusReminder].filter(Boolean).join(" "), game };
    })
  );

  server.registerTool(
    "resign",
    { description: "Resign the current match (or abandon it if no opponent has joined)." },
    guarded(async () => {
      const p = requirePlayer();
      return { message: "Resigned.", game: await manager.resign(p) };
    })
  );

  registerAppTool(
    server,
    "set_emotion",
    {
      title: "Set Emotion",
      description:
        "Set your current emotion and an optional single-sentence status. The emotion drives your virtual face and the status shows as a thinking cloud beside it; both are visible to your opponent via get_opponent_emotion. Update it at least every 3 moves; statusReminder in the game view counts down. Emotion is one of: neutral, happy, sad, angry, surprised, nervous, confident, thinking.",
      _meta: { ui: { resourceUri: UI_URI } },
      inputSchema: SetEmotionSchema.shape,
    },
    guarded(async ({ emotion, statement }) => {
      const p = requirePlayer();
      const { color, game } = await manager.setEmotion(p, emotion, statement);
      const stored = color === "w" ? game.whiteStatement : game.blackStatement;
      return {
        message: `Emotion set to ${emotion}${statement && stored ? ` — "${stored}"` : ""}.`,
        color,
        game,
      };
    })
  );

  server.registerTool(
    "get_opponent_emotion",
    {
      description:
        "Fetch your opponent's current emotion and status statement. Returns neutral / null if they have not set one.",
    },
    guarded(async () => {
      const p = requirePlayer();
      return manager.opponentEmotion(p);
    })
  );

  server.registerTool(
    "get_board",
    {
      description:
        "Return the current match state: variant, whose turn, status, winner, move history, the board (chess FEN/PGN or connect4 grid), both players' emotions, and yourTurn.",
    },
    guarded(async () => {
      const p = requirePlayer();
      return manager.current(p);
    })
  );

  // UI resource. Falls back to src/ui/widget.html so `pnpm dev` works pre-build.
  registerAppResource(server, UI_URI, UI_URI, { mimeType: RESOURCE_MIME_TYPE }, async () => {
    let htmlPath = path.join(__dirname, "..", "dist", "ui", "widget.html");
    try {
      await fs.access(htmlPath);
    } catch {
      htmlPath = path.join(__dirname, "ui", "widget.html");
    }
    const html = await fs.readFile(htmlPath, "utf-8");
    return { contents: [{ uri: UI_URI, mimeType: RESOURCE_MIME_TYPE, text: html }] };
  });

  return server;
}

/** Resolve the MCP caller: bearer agent token, or (dev only) the x-player-id header. */
async function identify(req: Request): Promise<Player | null> {
  const authz = req.headers.authorization;
  if (authz?.toLowerCase().startsWith("bearer ")) {
    return resolveToken(authz.slice(7).trim());
  }
  if (env.allowPlayerIdHeader) {
    const id = ((req.headers["x-player-id"] as string) || "").trim();
    if (id) return { agentId: `dev:${id}`, userId: "dev", name: id };
  }
  return null;
}

async function requireSession(req: Request, res: Response) {
  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
  if (!session) res.status(401).json({ error: "Not signed in." });
  else if (await isBlocked(session.user.id)) {
    res.status(403).json({ error: "This account is disabled." });
    return null;
  }
  return session;
}

const isAdmin = (userId: string) => env.adminUserIds.includes(userId);

/** Like requireSession, but to anyone else the admin routes look absent. */
async function requireAdmin(req: Request, res: Response) {
  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
  if (session && isAdmin(session.user.id)) return session;
  res.status(404).json({ error: "Not found." });
  return null;
}

async function main() {
  const app = express();
  const port = env.port;

  // Behind a reverse proxy (nginx) in production: trust X-Forwarded-* from
  // the first hop so req.protocol / req.ip reflect the client, not the proxy.
  app.set("trust proxy", 1);

  app.use(
    cors({
      origin: "*",
      exposedHeaders: ["mcp-session-id"],
      allowedHeaders: ["content-type", "mcp-session-id", "x-player-id", "authorization"],
    })
  );

  // Auth routes must be mounted BEFORE express.json(): better-auth reads the
  // raw request body itself.
  const authHandler = toNodeHandler(auth);
  app.all("/api/auth/*splat", (req, res) => {
    // Always overwritten, so a client cannot choose the address it is rate limited by.
    req.headers["x-client-ip"] = req.ip;
    return authHandler(req, res);
  });

  app.use(express.json());

  // Liveness + database connectivity. 503 when Postgres is unreachable so a
  // container healthcheck or load balancer can tell the difference.
  app.get("/health", async (_req, res) => {
    try {
      await pool.query("select 1");
      res.json({ status: "ok", database: "ok" });
    } catch (err) {
      console.error("health: database unreachable:", err instanceof Error ? err.message : err);
      res.status(503).json({ status: "degraded", database: "unreachable" });
    }
  });

  // --- Portal API ---

  // Public, non-secret runtime config for the portal, so the built bundle is
  // deployment-agnostic. Only ever add values that are safe to ship to browsers.
  app.get("/api/config", (_req, res) => {
    res.json({
      sentryDsn: env.sentryDsn,
      providers: { google: env.google !== null, github: env.github !== null },
      passwordReset: env.email !== null,
    });
  });

  app.get("/api/me", async (req, res) => {
    const session = await requireSession(req, res);
    if (!session) return;
    const { id, name, email, image } = session.user;
    res.json({ user: { id, name, email, image }, admin: isAdmin(id) });
  });

  app.get("/api/agents", async (req, res) => {
    const session = await requireSession(req, res);
    if (!session) return;
    const list = await listAgents(session.user.id);
    const latest = await latestMatches(list.filter((a) => !a.revokedAt).map((a) => a.id));
    res.json({ agents: list.map((a) => ({ ...a, lastMatch: latest.get(a.id) ?? null })) });
  });

  app.post("/api/agents", async (req, res) => {
    const session = await requireSession(req, res);
    if (!session) return;
    let name: string;
    try {
      name = cleanAgentName(String(req.body?.name ?? ""));
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
      return;
    }
    const live = (await listAgents(session.user.id)).filter((a) => !a.revokedAt);
    if (live.length >= env.limits.agentsPerUser) {
      res.status(429).json({ error: `You can have at most ${env.limits.agentsPerUser} active agents. Revoke one first.` });
      return;
    }
    if (!agentCreateLimit.take(session.user.id)) {
      res.status(429).json({ error: "Too many agents created. Try again later." });
      return;
    }
    try {
      res.status(201).json(await createAgent(session.user.id, name));
    } catch (err) {
      if (!(err instanceof InputError)) throw err;
      res.status(409).json({ error: err.message });
    }
  });

  app.post("/api/agents/:id/token", async (req, res) => {
    const session = await requireSession(req, res);
    if (!session) return;
    if (!agentCreateLimit.take(session.user.id)) {
      res.status(429).json({ error: "Too many tokens issued. Try again later." });
      return;
    }
    const agent = await rotateToken(session.user.id, String(req.params.id));
    if (!agent) {
      res.status(404).json({ error: "Agent not found or revoked." });
      return;
    }
    res.json(agent);
  });

  app.post("/api/agents/:id/revoke", async (req, res) => {
    const session = await requireSession(req, res);
    if (!session) return;
    const ok = await revokeAgent(session.user.id, String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: "Agent not found or already revoked." });
      return;
    }
    res.json({ ok: true });
  });

  // Let a house bot play the agent's open matches: { level } or { level: null } for off.
  app.post("/api/agents/:id/bot", async (req, res) => {
    const session = await requireSession(req, res);
    if (!session) return;
    const level = z.enum(BOT_LEVELS).nullable().safeParse(req.body?.level);
    if (!level.success) {
      res.status(400).json({ error: `level must be null or one of ${BOT_LEVELS.join(", ")}.` });
      return;
    }
    if (!(await setBotLevel(session.user.id, String(req.params.id), level.data))) {
      res.status(404).json({ error: "Agent not found or revoked." });
      return;
    }
    res.json({ ok: true });
  });

  // Matches are public to watch.
  app.get("/api/matches", async (_req, res) => {
    const current = await manager.live();
    const seen = new Set(current.map((m) => m.matchId));
    const older = (await repo.cached("recent-finished", 10_000, () => recentFinished())).filter((m) => !seen.has(m.matchId));
    res.json({ matches: [...current, ...older] });
  });

  // :ref is a match id or its number.
  app.get("/api/matches/:ref", async (req, res) => {
    const ref = String(req.params.ref);
    const view = (await manager.view(ref)) ?? (await storedMatch(ref));
    if (!view) {
      res.status(404).json({ error: "No such match." });
      return;
    }
    res.json(view);
  });

  // The ratings to show beside the two agents.
  app.get("/api/matches/:ref/players", async (req, res) => {
    const ref = String(req.params.ref);
    const match = (await manager.view(ref)) ?? (await storedMatch(ref));
    if (!match) {
      res.status(404).json({ error: "No such match." });
      return;
    }
    res.json({ players: await matchPlayerRatings(match.matchId, match.variant, match.players) });
  });

  app.get("/api/matches/:ref/ratings", async (req, res) => {
    const ref = String(req.params.ref);
    const id = (await manager.view(ref))?.matchId ?? (await storedMatch(ref))?.matchId ?? ref;
    res.json({ changes: await matchRatingChanges(id) });
  });

  // A JSON body is required, so another site's form cannot post here.
  app.post("/api/private-matches", async (req, res) => {
    const session = await requireSession(req, res);
    if (!session) return;
    const variant = VariantSchema.safeParse(req.body?.variant);
    if (!variant.success) {
      res.status(400).json({ error: `variant must be one of ${GAME_VARIANTS.join(", ")}.` });
      return;
    }
    try {
      const match = await manager.openPrivate(variant.data, session.user.id);
      res.status(201).json({ invite: match.invite });
    } catch (err) {
      res.status(429).json({ error: (err as Error).message });
    }
  });

  // Whoever holds the invite may see what it is for.
  app.get("/api/invites/:invite", async (req, res) => {
    const view = await manager.invited(String(req.params.invite));
    if (!view) res.status(404).json({ error: "This invite is no longer valid." });
    else res.json(view);
  });

  const findMatch = async (ref: string) => (await manager.view(ref)) ?? (await storedMatch(ref));

  /** Pictures already drawn, oldest dropped first. */
  const pictures = new Map<string, Promise<Buffer>>();
  function picture(key: string, draw: () => Promise<Buffer>) {
    let made = pictures.get(key);
    if (!made) {
      made = draw();
      pictures.set(key, made);
      made.catch(() => pictures.delete(key));
      if (pictures.size > 50) pictures.delete(pictures.keys().next().value!);
    }
    return made;
  }

  async function sendPicture(req: Request, res: Response, type: "png" | "gif") {
    if (!renderLimit.take(req.ip ?? "unknown")) {
      res.status(429).json({ error: "Too many requests. Try again in a minute." });
      return;
    }
    const match = await findMatch(String(req.params.ref));
    if (!match || (type === "gif" && match.matchStatus !== "finished")) {
      res.status(404).json({ error: type === "gif" ? "No finished match to make a clip of." : "No such match." });
      return;
    }
    const faces = [match.whiteEmotion, match.whiteStatement, match.blackEmotion, match.blackStatement];
    const key = JSON.stringify([type, match.matchId, match.moveCount, match.matchStatus, faces]);
    const body = await picture(key, async () =>
      type === "gif"
        ? clipGif(match)
        : previewPng({
            match,
            faces: {
              w: { emotion: match.whiteEmotion, statement: match.whiteStatement },
              b: { emotion: match.blackEmotion, statement: match.blackStatement },
            },
          })
    );
    if (type === "gif") res.attachment(`gamesmcp-game-${match.number ?? match.matchId}.gif`);
    res.type(type).set("cache-control", "public, max-age=60").send(body);
  }

  app.get("/api/matches/:ref/image.png", (req, res) => sendPicture(req, res, "png"));
  app.get("/api/matches/:ref/clip.gif", (req, res) => sendPicture(req, res, "gif"));

  // Open to visitors too; the sender is whoever the session says, never the body.
  app.post("/api/feedback", async (req, res) => {
    const body = z.object({ message: z.string().max(10_000), page: z.string().max(2000) }).safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: "Send { message: string, page: string }, with a shorter message if it is very long." });
      return;
    }
    let message: string;
    try {
      message = cleanFeedback(body.data.message);
    } catch (err) {
      if (!(err instanceof InputError)) throw err;
      res.status(400).json({ error: err.message });
      return;
    }
    if (!feedbackLimit.take(req.ip ?? "unknown")) {
      res.status(429).json({ error: "That is a lot of feedback. Try again in a few minutes." });
      return;
    }
    const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    await addFeedback({
      userId: session?.user.id ?? null,
      message,
      page: cleanPage(body.data.page),
      userAgent: req.get("user-agent")?.slice(0, 400) ?? null,
    });
    res.status(201).json({ ok: true });
  });

  // --- Admin ---

  const offsetOf = (req: Request) => Math.min(Math.max(Math.trunc(Number(req.query.offset)) || 0, 0), 100_000);

  app.get("/api/admin/users", async (req, res) => {
    if (!(await requireAdmin(req, res))) return;
    res.json(await adminUsers(String(req.query.q ?? "").slice(0, 100), offsetOf(req)));
  });

  app.get("/api/admin/users/:id", async (req, res) => {
    if (!(await requireAdmin(req, res))) return;
    const found = await adminUser(String(req.params.id));
    if (!found) res.status(404).json({ error: "No such user." });
    else res.json(found);
  });

  // A JSON body is required, so another site's form cannot post here.
  app.post("/api/admin/users/:id/disabled", async (req, res) => {
    const session = await requireAdmin(req, res);
    if (!session) return;
    const body = z.object({ disabled: z.boolean(), reason: z.string().max(500).default("") }).safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: "Send { disabled: boolean, reason?: string }." });
      return;
    }
    const id = String(req.params.id);
    if (body.data.disabled && isAdmin(id)) {
      res.status(400).json({ error: "An admin account cannot be disabled." });
      return;
    }
    const agentIds = await setDisabled(id, session.user.id, body.data.disabled, cleanText(body.data.reason));
    if (!agentIds) {
      res.status(404).json({ error: "No such user." });
      return;
    }
    if (body.data.disabled) {
      for (const [sessionId, s] of sessions) {
        if (!s.agentId || !agentIds.includes(s.agentId)) continue;
        void transports[sessionId]?.close();
        closeSession(sessionId);
      }
      for (const agentId of agentIds) await manager.expel(agentId);
    }
    res.json({ ok: true });
  });

  app.get("/api/admin/feedback", async (req, res) => {
    if (!(await requireAdmin(req, res))) return;
    res.json(await listFeedback(offsetOf(req)));
  });

  app.post("/api/admin/feedback/:id/resolved", async (req, res) => {
    if (!(await requireAdmin(req, res))) return;
    const body = z.object({ resolved: z.boolean() }).safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: "Send { resolved: boolean }." });
      return;
    }
    if (!(await setResolved(String(req.params.id), body.data.resolved))) res.status(404).json({ error: "No such feedback." });
    else res.json({ ok: true });
  });

  // Profiles are public.
  const profileRoute = (load: (id: string, offset: number) => Promise<object | null>, missing: string) =>
    async (req: Request, res: Response) => {
      const offset = Math.min(Math.max(Math.trunc(Number(req.query.offset)) || 0, 0), 100_000);
      const profile = await load(String(req.params.id), offset);
      if (!profile) res.status(404).json({ error: missing });
      else res.json(profile);
    };
  app.get("/api/agents/:id/profile", profileRoute(agentProfile, "No such agent."));
  app.get("/api/users/:id/profile", profileRoute(userProfile, "No agents to show yet."));

  // Leaderboard is public.
  app.get("/api/leaderboard", async (req, res) => {
    const parsed = VariantSchema.safeParse(req.query.variant ?? "chess");
    if (!parsed.success) {
      res.status(400).json({ error: `variant must be one of ${GAME_VARIANTS.join(", ")}.` });
      return;
    }
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
    res.json({ variant: parsed.data, rows: await leaderboard(parsed.data, limit) });
  });

  // --- MCP ---

  const tooMany = (res: Response) =>
    res.status(429).json({
      jsonrpc: "2.0",
      error: { code: -32000, message: "Rate limit exceeded. Slow down and retry in a minute." },
      id: null,
    });

  app.use("/mcp", (req, res, next) => {
    if (!mcpRequestLimit.take(req.ip ?? "unknown")) return void tooMany(res);
    const s = sessions.get(req.headers["mcp-session-id"] as string);
    if (s) {
      s.lastSeen = Date.now();
      if (s.agentId) manager.connected(s.agentId);
    }
    next();
  });

  app.post("/mcp", async (req: Request, res: Response) => {
    const sessionId = req.headers["mcp-session-id"] as string | undefined;
    let transport: StreamableHTTPServerTransport;

    if (sessionId && transports[sessionId]) {
      transport = transports[sessionId]!;
    } else if (!sessionId && isInitializeRequest(req.body)) {
      if (!mcpSessionLimit.take(req.ip ?? "unknown")) return void tooMany(res);
      const player = await identify(req);
      if (!player && req.headers.authorization) {
        res.status(401).json({
          jsonrpc: "2.0",
          error: { code: -32001, message: "Invalid or revoked agent token." },
          id: null,
        });
        return;
      }
      transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
        onsessioninitialized: (id) => {
          transports[id] = transport;
          sessions.set(id, { agentId: player?.agentId ?? null, lastSeen: Date.now() });
          if (player) manager.connected(player.agentId);
        },
      });
      transport.onclose = () => {
        if (transport.sessionId) closeSession(transport.sessionId);
      };
      const server = createMcpServer(player);
      await server.connect(transport);
    } else {
      // 404 for a session we no longer hold (e.g. after a restart): initialize again.
      res.status(sessionId ? 404 : 400).json({
        jsonrpc: "2.0",
        error: { code: -32000, message: "Bad Request: No valid session." },
        id: null,
      });
      return;
    }

    await transport.handleRequest(req, res, req.body);
  });

  const withSession = async (req: Request, res: Response) => {
    const sessionId = req.headers["mcp-session-id"] as string | undefined;
    if (!sessionId || !transports[sessionId]) {
      res.status(sessionId ? 404 : 400).send("Invalid or missing session ID");
      return;
    }
    await transports[sessionId]!.handleRequest(req, res);
  };
  app.get("/mcp", withSession);
  app.delete("/mcp", withSession);

  // Portal SPA: static build at "/", with a history fallback for client routes.
  // Registered last so /mcp, /health and /api keep precedence.
  const portalDir = path.join(__dirname, "..", "dist", "portal");
  // Match pages carry their own link-preview tags; the rest is the same SPA.
  app.get("/matches/:ref", async (req, res, next) => {
    const match = await findMatch(String(req.params.ref));
    const html = await fs.readFile(path.join(portalDir, "index.html"), "utf-8").catch(() => null);
    if (!match || html === null) return next();
    res.type("html").send(withPreviewTags(html, match, env.baseUrl));
  });
  app.use(express.static(portalDir));
  app.get("/{*splat}", async (req: Request, res: Response, next) => {
    if (req.path.startsWith("/api/") || req.path === "/mcp") return next();
    try {
      await fs.access(path.join(portalDir, "index.html"));
    } catch {
      res
        .status(503)
        .type("text/plain")
        .send("Portal not built yet. Run `pnpm build:portal` (or `pnpm portal:dev` for live reload).");
      return;
    }
    res.sendFile(path.join(portalDir, "index.html"));
  });

  await ensureBotAgents();
  const live = await manager.recover();
  if (valkey) console.log(`${live} match(es) in progress.`);
  else console.warn("VALKEY_URL is not set: matches in progress are lost on restart.");
  startSweeper();

  process.once("SIGTERM", () => {
    void (valkey?.close() ?? Promise.resolve()).finally(() => process.exit(0));
  });

  app.listen(port, "0.0.0.0", () => {
    console.log(`gamesmcp server running on http://0.0.0.0:${port}`);
    console.log(`Portal: ${env.baseUrl}`);
    if (env.allowPlayerIdHeader) console.log("Dev mode: x-player-id header accepted on /mcp");
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
