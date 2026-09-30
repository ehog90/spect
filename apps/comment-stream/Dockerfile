FROM node:26.10-alpine3.23 AS base

FROM base AS build

WORKDIR /app

COPY package.json package-lock.json tsconfig* nest-cli.json ./

RUN npm ci

COPY src/ ./src/

RUN npm run build && npm prune --omit=dev

FROM base AS runtime

WORKDIR /app
RUN apk add --no-cache tzdata \
	&& cp /usr/share/zoneinfo/Europe/Budapest /etc/localtime \
	&& apk del tzdata

COPY --from=build --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist

USER node

CMD ["node", "dist/main"]
