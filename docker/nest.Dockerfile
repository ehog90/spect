# syntax=docker/dockerfile:1
# Shared image of the NestJS services. Build context: the repo root.
#   docker build -f docker/nest.Dockerfile --build-arg APP=user-worker .
# Only the app and the workspace packages are copied in, so a change in another app keeps the cache.
ARG NODE_IMAGE=node:26.15-alpine3.25

FROM ${NODE_IMAGE} AS pnpm
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
RUN npm install -g pnpm@12.28.0
WORKDIR /repo

FROM pnpm AS build
ARG APP
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store pnpm fetch
COPY packages/ packages/
COPY apps/${APP}/ apps/${APP}/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --offline --frozen-lockfile --filter "{./apps/${APP}}..."
# Topological order: the workspace packages (entities) are built before the app.
RUN pnpm --filter "{./apps/${APP}}..." run build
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
