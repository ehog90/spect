# syntax=docker/dockerfile:1
# Build context: the repo root.
FROM node:26.14-alpine3.24 AS build
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
RUN npm install -g pnpm@12.28.0
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store pnpm fetch
COPY --exclude=Caddyfile apps/ui/ apps/ui/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --offline --frozen-lockfile --filter ./apps/ui
RUN pnpm --filter ./apps/ui run build

FROM caddy:2
RUN apk add --no-cache wget
WORKDIR /app
COPY apps/ui/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /repo/apps/ui/dist/browser /ui
EXPOSE 5003
