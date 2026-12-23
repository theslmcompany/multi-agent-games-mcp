# syntax=docker/dockerfile:1
# Multi-stage build: compile the server, the ext-apps widget and the portal,
# then ship only dist/, drizzle/ and production node_modules.

FROM node:22-alpine AS base
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /app

# --- production dependencies only ---
# devDependencies are stripped from package.json first: pnpm otherwise keeps
# root devDependencies that are optional peers of prod packages (better-auth
# -> vitest, drizzle-kit, vite ...) even with --prod, tripling the image.
# Versions still come from pnpm-lock.yaml; only the importer section differs.
FROM base AS deps
COPY package.json pnpm-lock.yaml ./
RUN node -e 'const fs=require("fs");const j=JSON.parse(fs.readFileSync("package.json"));delete j.devDependencies;fs.writeFileSync("package.json",JSON.stringify(j))' \
 && pnpm install --prod --prefer-offline \
 # The bot uses only the small single-threaded engine; drop the other 200 MB.
 && find node_modules/.pnpm/stockfish@*/node_modules/stockfish/bin -type f ! -name '*-lite-single.*' -delete

# --- full install + build ---
FROM base AS build
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

# --- runtime ---
FROM node:22-alpine AS runtime
ENV NODE_ENV=production
ENV PORT=9006
WORKDIR /app
COPY --from=deps  /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/drizzle ./drizzle
COPY package.json ./
USER node
EXPOSE 9006
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO /dev/null "http://127.0.0.1:${PORT}/health" || exit 1
# Apply pending migrations (drizzle/ relative to /app), then start.
CMD ["sh", "-c", "node dist/db/migrate.js && exec node dist/index.js"]
