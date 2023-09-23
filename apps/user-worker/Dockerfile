FROM node:20.7.0-alpine3.17

ARG NPM_TOKEN_ARG
ENV NPM_TOKEN $NPM_TOKEN_ARG

WORKDIR /app

RUN apk add tzdata
RUN echo "Europe/Budapest" >  /etc/timezone
RUN cp /usr/share/zoneinfo/Europe/Budapest /etc/localtime
RUN apk del tzdata

COPY package.json package-lock.json tsconfig* .swcrc nest-cli.json /app/
COPY .npmrc.actions .npmrc

RUN npm ci

COPY src/ /app/src/

RUN npm run build

CMD node dist/main