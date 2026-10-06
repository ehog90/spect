FROM mcr.microsoft.com/dotnet/sdk:10.0-alpine3.23-amd64 as build
WORKDIR /app
COPY Directory.*.props ./
COPY SpectBackend.Core/ SpectBackend.Core/
COPY SpectBackend.Api/ SpectBackend.Api/
RUN dotnet publish SpectBackend.Api/SpectBackend.Api.csproj -o /app/spect-backend

FROM mcr.microsoft.com/dotnet/aspnet:10.0-alpine3.23-amd64 as runtime
RUN apk add --no-cache tzdata
WORKDIR /app
COPY --from=build /app/spect-backend /app
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=10 CMD wget --quiet --tries=1 -O /dev/null http://127.0.0.1:5010/health || exit 1
ENTRYPOINT [ "dotnet", "/app/SpectBackend.Api.dll" ]
