# syntax=docker/dockerfile:1
# Imagem de produção self-hosted (standalone). Build por ambiente:
#   docker build --build-arg NEXT_PUBLIC_SUPABASE_URL=... -t realiza-app .
# As NEXT_PUBLIC_* entram como ARG porque são embutidas no bundle do
# browser em build time — staging e prod geram imagens distintas.

FROM node:24-slim AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable && corepack prepare pnpm@11.3.0 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_APP_ENV
ARG DEPLOYMENT_VERSION
ARG NEXT_SERVER_ACTIONS_ENCRYPTION_KEY
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_APP_ENV=$NEXT_PUBLIC_APP_ENV \
    DEPLOYMENT_VERSION=$DEPLOYMENT_VERSION \
    NEXT_SERVER_ACTIONS_ENCRYPTION_KEY=$NEXT_SERVER_ACTIONS_ENCRYPTION_KEY \
    NEXT_TELEMETRY_DISABLED=1
RUN pnpm build

FROM node:24-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000
COPY --from=build /app/public ./public
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
# next/image self-hosted precisa do sharp com binários nativos — o trace do
# standalone não carrega optional deps. A instalação isolada fica depois do
# COPY: instalar antes em /app faz o COPY falhar ao substituir o sharp já
# existente, e resolver na raiz do app esbarra na árvore de devDeps.
RUN mkdir -p /opt/sharp-deps && cd /opt/sharp-deps && \
    printf '{"name":"sharp-deps","private":true,"dependencies":{"sharp":"0.35.4"}}' > package.json && \
    npm install --omit=dev --no-audit --no-fund --loglevel=error && \
    rm -rf /app/node_modules/sharp /app/node_modules/@img && \
    cp -a node_modules/. /app/node_modules/ && \
    cd / && rm -rf /opt/sharp-deps && \
    npm cache clean --force
# next/image grava otimizações em .next/cache em runtime. Só esse diretório
# fica gravável pelo usuário node — o restante do artefato segue root-owned.
RUN mkdir -p /app/.next/cache && chown -R node:node /app/.next/cache
USER node
EXPOSE 3000
CMD ["node", "server.js"]
