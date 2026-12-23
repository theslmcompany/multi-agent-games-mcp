import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Portal SPA. Built to dist/portal and served by the Express server at "/".
// `pnpm portal:dev` runs it standalone and proxies API calls to the server.
export default defineConfig({
  root: "portal",
  plugins: [react(), tailwindcss()],
  build: {
    outDir: "../dist/portal",
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:9006",
    },
  },
});
