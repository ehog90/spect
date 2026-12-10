# syntax=docker/dockerfile:1
# Shared image of the NestJS services. Build context: the repo root.
#   docker build -f docker/nest.Dockerfile --build-arg APP=user-worker .
# Only the app and the workspace packages are copied in, so a change in another app keeps the cache.
ARG NODE_IMAGE=node:26.15-alpine3.25

FROM ${NODE_IMAGE} AS pnpm
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
RUN --mount=type=cache,id=npm,target=/root/.npm npm install -g pnpm@12.28.0
WORKDIR /repo

# The workspace packages are installed and built before the app is copied in, so a change in the app alone
# keeps these layers: only the app's install and build run again.
FROM pnpm AS packages
# No `pnpm fetch`: it put the dependencies of the whole monorepo (Angular, Nx, ...) into a layer of every image.
# The installs below take only what their filter needs; the store is a cache mount, shared between the images
# and not part of any layer.
# --trust-lockfile: the supply-chain check verifies the whole lockfile whatever the filter, and needs the full
# registry metadata of every package (~1 GB of JSON) for it: most of the install time on the server. The lockfile
# is verified by the local `pnpm install` that wrote it and by CI.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/ packages/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --trust-lockfile --filter "./packages/*"
# Topological order: entities and common before db.
RUN pnpm --filter "./packages/*" run build

FROM packages AS build
ARG APP
COPY apps/${APP}/ apps/${APP}/
# The packages already have their dist, so the injected copies in the app get it at install time.
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --trust-lockfile --filter "{./apps/${APP}}..."
RUN pnpm --filter "./apps/${APP}" run build
# deploy writes a new lockfile for the app and runs the supply-chain check on it, which needs registry
# metadata that is not cached offline. Its entries are a subset of the root lockfile, which install checked.
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm --filter "./apps/${APP}" deploy --prod --offline --trust-lockfile /out

FROM ${NODE_IMAGE} AS runtime
RUN apk add --no-cache tzdata \
    && cp /usr/share/zoneinfo/Europe/Budapest /etc/localtime \
    && apk del tzdata
WORKDIR /app
COPY --from=build --chown=node:node /out ./
USER node
CMD ["node", "dist/main"]
