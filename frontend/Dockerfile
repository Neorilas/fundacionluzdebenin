# ─── Stage 1: Build Next.js (standalone) ────────────────────────────────────
# Next se compila en la plataforma de la máquina que construye (x86 nativo, sin
# QEMU): lo que sale de `next build` es JavaScript. Solo el runner es arm64.
FROM --platform=$BUILDPLATFORM node:22-alpine AS builder

WORKDIR /app
COPY package*.json ./
RUN npm ci --silent

COPY next.config.mjs ./
COPY tailwind.config.ts ./
COPY postcss.config.js ./
COPY tsconfig.json ./
COPY src ./src/
COPY public ./public/

# NEXT_PUBLIC_API_URL must be the public domain — baked at build time
ARG NEXT_PUBLIC_API_URL=https://fundacionluzdebenin.org
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ENV NODE_ENV=production
# Node da solo 250 ms a cada IP para conectar; con la red lenta, next/font no
# llega a Google Fonts (ETIMEDOUT) y falla el build. Solo afecta a esta etapa.
ENV NODE_OPTIONS=--network-family-autoselection-attempt-timeout=5000

RUN npm run build


# ─── Stage 2: Serve with Node.js standalone ──────────────────────────────────
FROM node:22-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

EXPOSE 3000
CMD ["node", "server.js"]
