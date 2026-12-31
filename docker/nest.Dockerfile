# syntax=docker/dockerfile:1
# Shared image of the NestJS services. Build context: the repo root.
#   docker build -f docker/nest.Dockerfile --build-arg APP=user-worker .
# Only the app and the workspace packages are copied in, so a change in another app keeps the cache.
ARG NODE_IMAGE=node:26.15-alpine3.25

FROM ${NODE_IMAGE} AS pnpm
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
RUN --mount=type=cache,id=npm,target=/root/.npm npm install -g pnpm@12.28.0
WORKDIR /repo

# Only the manifests are copied before the install, so the install layer is kept until a dependency or the
# lockfile changes: a change in the source of a package or the app reruns only the builds after it.
# A new workspace package needs its package.json listed here.
FROM pnpm AS build
ARG APP
# No `pnpm fetch`: it put the dependencies of the whole monorepo (Angular, Nx, ...) into a layer of every image.
# The install takes only what the app needs; the store is a cache mount, shared between the images and not
# part of any layer.
# --trust-lockfile: the supply-chain check verifies the whole lockfile whatever the filter, and needs the full
# registry metadata of every package (~1 GB of JSON) for it: most of the install time on the server. The lockfile
# is verified by the local `pnpm install` that wrote it and by CI.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/common/package.json packages/common/
COPY packages/db/package.json packages/db/
COPY packages/entities/package.json packages/entities/
COPY packages/geo/package.json packages/geo/
COPY packages/kafka/package.json packages/kafka/
COPY apps/${APP}/package.json apps/${APP}/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --trust-lockfile --filter "{./apps/${APP}}..."
# The packages the app depends on, in topological order (entities and common before db). After each build,
# pnpm syncs its dist into the injected copies in the consumers (syncInjectedDepsAfterScripts).
COPY packages/ packages/
RUN pnpm --filter "{./apps/${APP}}^..." run build
COPY apps/${APP}/ apps/${APP}/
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
