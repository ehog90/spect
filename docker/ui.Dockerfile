# syntax=docker/dockerfile:1
# Build context: the repo root.
# Same Node image as docker/nest.Dockerfile, so the server keeps one copy of it.
FROM node:26.15-alpine3.25 AS build
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
RUN --mount=type=cache,id=npm,target=/root/.npm npm install -g pnpm@12.28.0
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY --exclude=Caddyfile apps/ui/ apps/ui/
# Only the UI's dependencies (no `pnpm fetch` of the whole monorepo); store and registry metadata are cache mounts.
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store --mount=type=cache,id=pnpm-cache,target=/root/.cache/pnpm \
    pnpm install --frozen-lockfile --filter ./apps/ui
RUN pnpm --filter ./apps/ui run build

FROM caddy:2
RUN apk add --no-cache wget
WORKDIR /app
COPY apps/ui/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /repo/apps/ui/dist/browser /ui
EXPOSE 5003
