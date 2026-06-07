# Pin to Node.js 25.8.2+ to fix CVE-2026-21714 (HTTP/2 Http2Session object leak).
# DO NOT change this back to an unpinned floating tag such as node:25-alpine.
# When upgrading, verify the new tag includes the CVE-2026-21714 fix (≥ 25.8.2).
FROM node:25.8.2-alpine AS deps

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# ---- build stage ----
FROM node:25.8.2-alpine AS builder

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# ---- runtime stage ----
FROM node:25.8.2-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
# Impose a heap ceiling so V8 respects the pod memory limit rather than sizing
# from host RAM. Adjust the value to ~80 % of resources.limits.memory.
ENV NODE_OPTIONS="--max-old-space-size=200"

COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

EXPOSE 3000

CMD ["node", "server.js"]
