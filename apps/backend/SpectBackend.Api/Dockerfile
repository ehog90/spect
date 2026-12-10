# syntax=docker/dockerfile:1
FROM mcr.microsoft.com/dotnet/sdk:11.0-alpine3.24-amd64 as build
WORKDIR /app
COPY Directory.*.props ./
COPY SpectBackend.Core/SpectBackend.Core.csproj SpectBackend.Core/
COPY SpectBackend.Api/SpectBackend.Api.csproj SpectBackend.Api/
# Restore only depends on the project files: a code change keeps this layer and its packages.
# The HTTP cache mount spares the downloads when a project file does change.
RUN --mount=type=cache,id=nuget-http,target=/nuget-http-cache \
    NUGET_HTTP_CACHE_PATH=/nuget-http-cache dotnet restore SpectBackend.Api/SpectBackend.Api.csproj
COPY SpectBackend.Core/ SpectBackend.Core/
COPY SpectBackend.Api/ SpectBackend.Api/
RUN dotnet publish SpectBackend.Api/SpectBackend.Api.csproj --no-restore -o /app/spect-api

FROM mcr.microsoft.com/dotnet/aspnet:11.0-alpine3.24-amd64 as runtime
RUN apk add --no-cache tzdata
WORKDIR /app
COPY --from=build /app/spect-api /app
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=10 CMD wget --quiet --tries=1 -O /dev/null http://127.0.0.1:5010/health || exit 1
ENTRYPOINT [ "dotnet", "/app/SpectBackend.Api.dll" ]
