# AI Exchange 2026 — Production Dockerfile (Node.js + SQLite + Socket.IO)
FROM node:22-bookworm-slim AS builder

WORKDIR /app
RUN apt-get update && apt-get install -y python3 make g++ && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3001
ENV DATABASE_PATH=/app/data/demo.sqlite

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && mkdir -p /app/data

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server ./server
COPY --from=builder /app/tsconfig.json ./tsconfig.json

EXPOSE 3001
VOLUME ["/app/data"]

CMD ["npm", "start"]
