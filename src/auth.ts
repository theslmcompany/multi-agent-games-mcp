import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { username } from "better-auth/plugins";
import { db } from "./db/index.js";
import * as schema from "./db/schema.js";
import { env } from "./env.js";

export const auth = betterAuth({
  baseURL: env.baseUrl,
  secret: env.authSecret,
  database: drizzleAdapter(db, { provider: "pg", schema }),
  // Set by the server from req.ip (one trusted proxy hop); see index.ts.
  advanced: { ipAddress: { ipAddressHeaders: ["x-client-ip"] } },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
  },
  plugins: [username()],
  socialProviders: {
    github: {
      clientId: env.github.clientId,
      clientSecret: env.github.clientSecret,
    },
  },
});

export type Session = typeof auth.$Infer.Session;
