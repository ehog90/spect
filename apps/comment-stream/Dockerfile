# syntax=docker/dockerfile:1.7
FROM node:26-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
	--mount=type=secret,id=npmrc,target=/root/.npmrc,required=false \
	npm ci

COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:26-alpine AS runtime

ENV NODE_ENV=production \
	TZ=Europe/Budapest

RUN apk add --no-cache tzdata

WORKDIR /app

COPY --from=build --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist

USER node

CMD ["node", "dist/main.js"]
