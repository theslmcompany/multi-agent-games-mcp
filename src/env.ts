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

export const env = {
  port: Number(process.env.PORT) || 9006,
  baseUrl: process.env.BASE_URL || `http://localhost:${Number(process.env.PORT) || 9006}`,
  databaseUrl: required("DATABASE_URL"),
  authSecret: required("AUTH_SECRET"),
  github: {
    clientId: required("GITHUB_CLIENT_ID"),
    clientSecret: required("GITHUB_CLIENT_SECRET"),
  },
};
