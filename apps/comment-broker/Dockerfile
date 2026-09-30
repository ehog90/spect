FROM node:26.10-alpine3.23 AS build

ARG NPM_TOKEN_ARG
WORKDIR /app

RUN apk add --no-cache tzdata \
	&& cp /usr/share/zoneinfo/Europe/Budapest /etc/localtime \
	&& apk del tzdata

COPY package.json package-lock.json tsconfig* .swcrc nest-cli.json /app/
COPY .npmrc.actions .npmrc

RUN NPM_TOKEN="$NPM_TOKEN_ARG" npm ci \
	&& rm -f .npmrc \
	&& npm cache clean --force

COPY src/ /app/src/

RUN npm run build \
	&& npm prune --omit=dev

FROM node:26.10-alpine3.23 AS runtime

WORKDIR /app
ENV NODE_ENV=production

RUN apk add --no-cache tzdata \
	&& cp /usr/share/zoneinfo/Europe/Budapest /etc/localtime \
	&& apk del tzdata

COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./package.json

USER node

CMD ["node", "dist/main"]
