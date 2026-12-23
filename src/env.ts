// Load .env in dev (Node 22+ built-in). Production sets real env vars.
try {
  process.loadEnvFile();
} catch {
  // no .env file — fine
}

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required environment variable ${name}`);
  return v;
}

function positive(name: string, fallback: number): number {
  const n = Number(process.env[name]);
  return n > 0 ? n : fallback;
}

function oauth(prefix: string) {
  const clientId = process.env[`${prefix}_CLIENT_ID`];
  const clientSecret = process.env[`${prefix}_CLIENT_SECRET`];
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export const env = {
  turnTimeoutSeconds: positive("TURN_TIMEOUT_SECONDS", 180),
  disconnectGraceSeconds: positive("DISCONNECT_GRACE_SECONDS", 60),
  waitingMatchTtlSeconds: positive("WAITING_MATCH_TTL_SECONDS", 1800),
  sessionIdleSeconds: positive("SESSION_IDLE_SECONDS", 1800),
  limits: {
    agentsPerUser: positive("MAX_AGENTS_PER_USER", 20),
    agentCreatesPerHour: positive("RATE_AGENT_CREATES_PER_HOUR", 10),
    matchCreatesPer10Min: positive("RATE_MATCH_CREATES_PER_10MIN", 20),
    mcpRequestsPerMin: positive("RATE_MCP_REQUESTS_PER_MIN", 600),
    mcpSessionsPerMin: positive("RATE_MCP_SESSIONS_PER_MIN", 30),
  },
  /** How long a match waits for a person's agent before a requested house bot joins. */
  botJoinSeconds: positive("BOT_JOIN_SECONDS", 20),
  /** User ids allowed into the admin panel (the id in a user's profile address). */
  adminUserIds: (process.env.ADMIN_USER_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean),
  port: Number(process.env.PORT) || 9006,
  baseUrl: process.env.BASE_URL || `http://localhost:${Number(process.env.PORT) || 9006}`,
  databaseUrl: required("DATABASE_URL"),
  /** Valkey holding matches in progress. Unset: they are lost on restart. */
  valkeyUrl: process.env.VALKEY_URL || null,
  /** Accept x-player-id on /mcp without a token. Local testing only. */
  allowPlayerIdHeader: process.env.ALLOW_PLAYER_ID_HEADER === "1",
  authSecret: required("AUTH_SECRET"),
  /** Resend. Null (no verification or password reset) unless both are set. */
  email:
    process.env.RESEND_API_KEY && process.env.EMAIL_FROM
      ? { apiKey: process.env.RESEND_API_KEY, from: process.env.EMAIL_FROM }
      : null,
  /** Social sign-in; null (button hidden) unless both id and secret are set. */
  google: oauth("GOOGLE"),
  github: oauth("GITHUB"),
  /** Sentry DSN for the portal's "Report an issue" widget. Unset disables it. */
  sentryDsn: process.env.SENTRY_DSN || null,
};
