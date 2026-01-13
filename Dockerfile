FROM oven/bun:1 AS base
WORKDIR /app

# Install dependencies
FROM base AS deps
COPY package.json bun.lock* ./
RUN bun install --frozen-lockfile

# Build/run
FROM base AS runner
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Run migrations on start, then start server
ENV NODE_ENV=production
EXPOSE 3000
CMD ["bun", "run", "src/server.ts"]
