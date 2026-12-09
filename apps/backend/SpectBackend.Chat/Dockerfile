FROM mcr.microsoft.com/dotnet/sdk:11.0-alpine3.24-amd64 as build
WORKDIR /app
COPY Directory.*.props ./
COPY SpectBackend.Core/ SpectBackend.Core/
COPY SpectBackend.Chat/ SpectBackend.Chat/
RUN dotnet publish SpectBackend.Chat/SpectBackend.Chat.csproj -o /app/spect-chat

FROM mcr.microsoft.com/dotnet/aspnet:11.0-alpine3.24-amd64 as runtime
RUN apk add --no-cache tzdata
WORKDIR /app
COPY --from=build /app/spect-chat /app
ENV ASPNETCORE_URLS=http://+:5040
EXPOSE 5040
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 CMD wget --quiet --tries=1 -O /dev/null http://127.0.0.1:5040/health/ready || exit 1
ENTRYPOINT [ "dotnet", "/app/SpectBackend.Chat.dll" ]
