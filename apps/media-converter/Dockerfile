FROM golang:1.27-alpine3.24 AS build
RUN apk add --no-cache build-base pkgconf vips-dev
WORKDIR /app
COPY SpectMediaConverterGo/go.mod SpectMediaConverterGo/go.sum ./
RUN go mod download
COPY SpectMediaConverterGo/ ./
RUN CGO_ENABLED=1 go build -o /out/spectmediaconverter .

FROM alpine:3.24 AS runtime
RUN apk add --no-cache wget vips
COPY --from=build /out/spectmediaconverter /app/spectmediaconverter
ENTRYPOINT [ "/app/spectmediaconverter" ]
