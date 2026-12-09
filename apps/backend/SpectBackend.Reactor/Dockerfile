FROM mcr.microsoft.com/dotnet/sdk:11.0-alpine3.24-amd64 as build
WORKDIR /app
COPY Directory.*.props ./
COPY SpectBackend.Core/ SpectBackend.Core/
COPY SpectBackend.Reactor/ SpectBackend.Reactor/
RUN dotnet publish SpectBackend.Reactor/SpectBackend.Reactor.csproj -o /app/out

FROM mcr.microsoft.com/dotnet/aspnet:11.0-alpine3.24-amd64 as runtime
RUN apk add --no-cache tzdata wget
WORKDIR /app
COPY --from=build /app/out /app
ENTRYPOINT [ "dotnet", "/app/SpectBackend.Reactor.dll" ]
