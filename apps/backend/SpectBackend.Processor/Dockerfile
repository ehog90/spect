# syntax=docker/dockerfile:1
FROM mcr.microsoft.com/dotnet/sdk:11.0-alpine3.24-amd64 as build
WORKDIR /app
COPY Directory.*.props ./
COPY SpectBackend.Core/SpectBackend.Core.csproj SpectBackend.Core/
COPY SpectBackend.Processor/SpectBackend.Processor.csproj SpectBackend.Processor/
# Restore only depends on the project files: a code change keeps this layer and its packages.
# The HTTP cache mount spares the downloads when a project file does change.
RUN --mount=type=cache,id=nuget-http,target=/nuget-http-cache \
    NUGET_HTTP_CACHE_PATH=/nuget-http-cache dotnet restore SpectBackend.Processor/SpectBackend.Processor.csproj
COPY SpectBackend.Core/ SpectBackend.Core/
COPY SpectBackend.Processor/ SpectBackend.Processor/
RUN dotnet publish SpectBackend.Processor/SpectBackend.Processor.csproj --no-restore -o /app/out

FROM mcr.microsoft.com/dotnet/aspnet:11.0-alpine3.24-amd64 as runtime
RUN apk add --no-cache tzdata wget
WORKDIR /app
COPY --from=build /app/out /app
ENTRYPOINT [ "dotnet", "/app/SpectBackend.Processor.dll" ]
