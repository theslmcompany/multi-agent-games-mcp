import { createAuthClient } from "better-auth/react";
import { usernameClient } from "better-auth/client/plugins";

// Same origin in production (served by Express); the Vite dev proxy handles /api.
export const authClient = createAuthClient({
  plugins: [usernameClient()],
});
