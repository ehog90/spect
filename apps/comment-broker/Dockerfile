FROM node:26.10-alpine3.23 AS build

ARG NPM_TOKEN_ARG
ENV NPM_TOKEN=$NPM_TOKEN_ARG

WORKDIR /app

COPY package.json package-lock.json tsconfig* .swcrc nest-cli.json ./
COPY .npmrc.actions .npmrc

RUN npm ci

COPY src/ ./src/

RUN npm run build && npm prune --omit=dev

FROM node:26.10-alpine3.23 AS runtime

WORKDIR /app
RUN apk add --no-cache tzdata \
	&& cp /usr/share/zoneinfo/Europe/Budapest /etc/localtime \
	&& apk del tzdata

COPY --from=build --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist

USER node

CMD ["node", "dist/main"]
