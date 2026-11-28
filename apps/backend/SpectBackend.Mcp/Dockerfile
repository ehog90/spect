FROM mcr.microsoft.com/dotnet/sdk:10.0-alpine3.23-amd64 as build
WORKDIR /app
COPY Directory.*.props ./
COPY SpectBackend.Core/ SpectBackend.Core/
COPY SpectBackend.Mcp/ SpectBackend.Mcp/
RUN dotnet publish SpectBackend.Mcp/SpectBackend.Mcp.csproj -o /app/spect-mcp

FROM mcr.microsoft.com/dotnet/aspnet:10.0-alpine3.23-amd64 as runtime
RUN apk add --no-cache icu-data-full icu-libs tzdata
ENV DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=false
WORKDIR /app
COPY --from=build /app/spect-mcp /app
ENV ASPNETCORE_URLS=http://+:5030
EXPOSE 5030
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 CMD wget --quiet --tries=1 -O /dev/null http://127.0.0.1:5030/health/ready || exit 1
ENTRYPOINT [ "dotnet", "/app/SpectBackend.Mcp.dll" ]
