# syntax=docker/dockerfile:1

FROM node:26.10-alpine3.23 AS builder

WORKDIR /app
RUN apk add --no-cache git
COPY package.json package-lock.json ./
RUN LEFTHOOK=0 npm ci
COPY --exclude=.git --exclude=Caddyfile . .
RUN npm run build
COPY .git .git
RUN npm run stamp-build

FROM caddy:2.11.8-alpine

RUN apk add --no-cache wget

WORKDIR /app
COPY ./Caddyfile /etc/caddy/Caddyfile
COPY --from=builder /app/dist/browser /ui
EXPOSE 5003
