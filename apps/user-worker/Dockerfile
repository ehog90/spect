FROM node:21.7.3-alpine3.19

ARG NPM_TOKEN_ARG
ENV NPM_TOKEN $NPM_TOKEN_ARG

WORKDIR /app

RUN apk add tzdata
RUN cp /usr/share/zoneinfo/Europe/Budapest /etc/localtime
RUN apk del tzdata

COPY package.json package-lock.json tsconfig* .swcrc nest-cli.json /app/
COPY .npmrc.actions .npmrc

RUN npm ci

COPY src/ /app/src/

RUN npm run build

HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=10 \
	CMD node -e "require('http').get('http://127.0.0.1:6525/health', response => process.exit(response.statusCode === 200 ? 0 : 1)).on('error', () => process.exit(1))"

CMD ["node", "dist/main"]