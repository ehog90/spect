FROM node:26.13-alpine3.24 AS base

FROM base AS build

ARG NPM_TOKEN_ARG
ENV NPM_TOKEN=$NPM_TOKEN_ARG

WORKDIR /app

COPY package.json package-lock.json tsconfig* .swcrc nest-cli.json ./
COPY .npmrc.actions .npmrc

RUN npm ci --ignore-scripts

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

CMD ["node", "dist/main"]
