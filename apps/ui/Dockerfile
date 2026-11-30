# syntax=docker/dockerfile:1

FROM node:26.13-alpine3.24 AS builder

WORKDIR /app
COPY package.json package-lock.json ./
RUN LEFTHOOK=0 npm ci
COPY --exclude=.git --exclude=Caddyfile . .
RUN npm run build

FROM caddy:2.11.9-debian13-fips

RUN apk add --no-cache wget

WORKDIR /app
COPY ./Caddyfile /etc/caddy/Caddyfile
COPY --from=builder /app/dist/browser /ui
EXPOSE 5003
