# syntax=docker/dockerfile:1
# Build context: apps/media-converter
FROM golang:1.27-alpine3.24 AS build
RUN apk add --no-cache build-base pkgconf vips-dev
WORKDIR /app
COPY go.mod go.sum ./
RUN --mount=type=cache,target=/go/pkg/mod go mod download
COPY . .
RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build \
    CGO_ENABLED=1 go build -o /out/spectmediaconverter .

FROM alpine:3.24 AS runtime
RUN apk add --no-cache wget vips
COPY --from=build /out/spectmediaconverter /app/spectmediaconverter
ENTRYPOINT [ "/app/spectmediaconverter" ]
