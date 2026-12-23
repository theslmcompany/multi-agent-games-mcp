import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { username } from "better-auth/plugins";
import { db } from "./db/index.js";
import * as schema from "./db/schema.js";
import { env } from "./env.js";
import { sendEmail, type Email } from "./email.js";
import { isBlocked } from "./blocks.js";
import { cleanDisplayName } from "./sanitize.js";

/** Display names are public, whether typed here or copied from Google or GitHub. */
function cleanNames<T extends Record<string, unknown>>(user: T) {
  const data: Record<string, unknown> = { ...user };
  for (const key of ["name", "displayUsername"]) {
    if (typeof data[key] === "string") data[key] = cleanDisplayName(data[key] as string);
  }
  return { data: data as T };
}

// Not awaited by the request, so response time does not reveal whether an account exists.
function deliver(email: Email) {
  void sendEmail(env.email!, email).catch((err: Error) => console.error("email:", err.message));
}

export const auth = betterAuth({
  baseURL: env.baseUrl,
  secret: env.authSecret,
  database: drizzleAdapter(db, { provider: "pg", schema }),
  // Set by the server from req.ip (one trusted proxy hop); see index.ts.
  advanced: { ipAddress: { ipAddressHeaders: ["x-client-ip"] } },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    ...(env.email && {
      requireEmailVerification: true,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }: { user: { email: string }; url: string }) =>
        deliver({
          to: user.email,
          subject: "Reset your password",
          intro: "Use this link within an hour to choose a new password.",
          action: "Choose a new password",
          url,
        }),
    }),
  },
  ...(env.email && {
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user, url }: { user: { email: string }; url: string }) =>
        deliver({
          to: user.email,
          subject: "Verify your email",
          intro: "Confirm this address to finish creating your account.",
          action: "Verify my email",
          url,
        }),
    },
  }),
  // Every way of signing in ends by creating a session, so this covers them all.
  databaseHooks: {
    user: {
      create: { before: async (user) => cleanNames(user) },
      update: { before: async (user) => cleanNames(user) },
    },
    session: {
      create: {
        before: async (session) => {
          if (await isBlocked(session.userId)) throw new APIError("FORBIDDEN", { message: "This account is disabled." });
        },
      },
    },
  },
  plugins: [username()],
  socialProviders: {
    ...(env.google && { google: env.google }),
    ...(env.github && { github: env.github }),
  },
});

export type Session = typeof auth.$Infer.Session;
