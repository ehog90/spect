FROM node:26.10-alpine3.23

ARG NPM_TOKEN_ARG
ENV NPM_TOKEN $NPM_TOKEN_ARG

WORKDIR /app

RUN apk add tzdata
RUN cp /usr/share/zoneinfo/Europe/Budapest /etc/localtime
RUN apk del tzdata

COPY package.json package-lock.json tsconfig* .swcrc nest-cli.json /app/
COPY .npmrc.actions .npmrc

RUN npm ci --ignore-scripts

COPY src/ /app/src/

RUN npm run build

CMD ["node", "dist/main"]