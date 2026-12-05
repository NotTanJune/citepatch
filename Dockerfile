FROM oven/bun:1 AS builder
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build

FROM oven/bun:1-slim
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --production --frozen-lockfile
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/app/dist ./app/dist
COPY --from=builder /app/playbooks ./playbooks
RUN mkdir -p /app/runs

EXPOSE 8080
ENV PORT=8080
CMD ["bun", "dist/server/index.js"]
