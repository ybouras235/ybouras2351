# syntax=docker/dockerfile:1.7
# Images de production de FinancePilot (ADR 0001 : un seul code backend, deux processus).
#   docker build --target api -t financepilot-api .   → API HTTP, worker et migrations
#   docker build --target web -t financepilot-web .   → frontend Next.js (sortie standalone)
#
# Derrière un proxy d'entreprise qui inspecte le TLS : fournir son certificat comme secret
# BuildKit (jamais copié dans une couche de l'image) et le proxy en argument standard :
#   docker build --secret id=build_ca,src=ca.crt --build-arg HTTPS_PROXY=… --build-arg https_proxy=… .

ARG NODE_IMAGE=node:22-bookworm-slim

# ---------------------------------------------------------------------------
# Construction : dépendances installées depuis le lockfile, puis build de tous les paquets.
# ---------------------------------------------------------------------------
FROM ${NODE_IMAGE} AS build
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true NEXT_TELEMETRY_DISABLED=1
# OpenSSL : requis par les moteurs Prisma.
RUN --mount=type=secret,id=build_ca,required=false,mode=0444 \
    APT_OPTS=""; if [ -f /run/secrets/build_ca ]; then \
      sed -i 's|http://deb.debian.org|https://deb.debian.org|g' /etc/apt/sources.list.d/debian.sources; \
      APT_OPTS="-o Acquire::https::CAInfo=/run/secrets/build_ca"; fi \
 && apt-get $APT_OPTS update && apt-get $APT_OPTS install -y --no-install-recommends openssl \
 && rm -rf /var/lib/apt/lists/*
RUN corepack enable
WORKDIR /repo
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/contracts/package.json packages/contracts/
COPY packages/money/package.json packages/money/
COPY packages/tsconfig/package.json packages/tsconfig/
COPY packages/eslint-config/package.json packages/eslint-config/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store --mount=type=secret,id=build_ca,required=false \
    if [ -f /run/secrets/build_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/build_ca; fi \
 && pnpm install --frozen-lockfile --ignore-scripts
COPY . .
RUN --mount=type=secret,id=build_ca,required=false,mode=0444 \
    if [ -f /run/secrets/build_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/build_ca; fi \
 && pnpm exec turbo run build --filter=@financepilot/api --filter=@financepilot/web
# API autonome : dépendances de production seulement, paquets partagés copiés (pas de liens).
RUN --mount=type=cache,id=pnpm,target=/pnpm/store --mount=type=secret,id=build_ca,required=false \
    if [ -f /run/secrets/build_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/build_ca; fi \
 && pnpm --filter @financepilot/api deploy --prod --legacy /prod/api \
 && cd /prod/api && ./node_modules/.bin/prisma generate

# ---------------------------------------------------------------------------
# API (et worker, et migrations) : Chromium et polices arabes pour les rapports PDF (ADR 0009).
# ---------------------------------------------------------------------------
FROM ${NODE_IMAGE} AS api
RUN --mount=type=secret,id=build_ca,required=false,mode=0444 \
    APT_OPTS=""; if [ -f /run/secrets/build_ca ]; then \
      sed -i 's|http://deb.debian.org|https://deb.debian.org|g' /etc/apt/sources.list.d/debian.sources; \
      APT_OPTS="-o Acquire::https::CAInfo=/run/secrets/build_ca"; fi \
 && apt-get $APT_OPTS update \
 && apt-get $APT_OPTS install -y --no-install-recommends chromium fonts-dejavu-core fonts-noto-core openssl tini ca-certificates \
 && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production PDF_CHROMIUM_PATH=/usr/bin/chromium API_PORT=3001
WORKDIR /app
COPY --from=build --chown=node:node /prod/api ./
USER node
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.API_PORT||3001)+'/api/v1/health/live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["/usr/bin/tini", "--"]
# Worker : « node dist/worker.js » ; migrations : « ./node_modules/.bin/prisma migrate deploy ».
CMD ["node", "dist/main.js"]

# ---------------------------------------------------------------------------
# Web : serveur Next.js autonome. API_INTERNAL_URL est lue à l'exécution (ADR 0007).
# ---------------------------------------------------------------------------
FROM ${NODE_IMAGE} AS web
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/fr/status').then(r=>process.exit(r.status<500?0:1)).catch(()=>process.exit(1))"
CMD ["node", "apps/web/server.js"]
