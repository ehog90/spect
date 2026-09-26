FROM node:21.7.3-alpine3.19

ARG NPM_TOKEN_ARG
ENV NPM_TOKEN $NPM_TOKEN_ARG

WORKDIR /app
RUN apk add --no-cache tzdata
RUN cp /usr/share/zoneinfo/Europe/Budapest /etc/localtime
RUN apk del tzdata

COPY package.json package-lock.json tsconfig* .swcrc nest-cli.json /app/
COPY .npmrc.actions .npmrc

RUN npm ci

COPY src/ /app/src/

RUN npm run build

HEALTHCHECK --interval=30s --timeout=3s --start-period=60s --retries=10 \
	CMD node -e "fetch('http://127.0.0.1:6700/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "dist/main"]
