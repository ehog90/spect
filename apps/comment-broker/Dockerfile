FROM node:26.10-alpine3.23 AS base

FROM base AS build

ARG NPM_TOKEN_ARG
ENV NPM_TOKEN=$NPM_TOKEN_ARG

WORKDIR /app

COPY package.json package-lock.json tsconfig* .swcrc nest-cli.json ./
COPY .npmrc.actions .npmrc

RUN npm ci

COPY src/ ./src/

RUN npm run build

FROM base AS runtime

ARG NPM_TOKEN_ARG

WORKDIR /app
RUN apk add --no-cache tzdata \
	&& cp /usr/share/zoneinfo/Europe/Budapest /etc/localtime \
	&& apk del tzdata

COPY --from=build /app/package.json /app/package-lock.json ./
COPY .npmrc.actions .npmrc
COPY --from=build --chown=node:node /app/dist ./dist

RUN NPM_TOKEN=$NPM_TOKEN_ARG npm ci --omit=dev --ignore-scripts \
	&& rm -f .npmrc

RUN chown -R node:node /app

USER node

CMD ["node", "dist/main"]
