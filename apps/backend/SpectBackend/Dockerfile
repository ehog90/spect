FROM mcr.microsoft.com/dotnet/sdk:8.0.402-alpine3.20-amd64 as build
WORKDIR /app
COPY . .
RUN dotnet restore
RUN dotnet publish -o /app/spect-backend

FROM mcr.microsoft.com/dotnet/aspnet:8.0.8-alpine3.20-amd64 as runtime
RUN apk add --no-cache tzdata
WORKDIR /app
COPY --from=build /app/spect-backend /app
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=10 CMD wget --quiet --tries=1 -O /dev/null http://127.0.0.1:5010/health || exit 1
ENTRYPOINT [ "dotnet", "/app/SpectBackend.dll" ]
