FROM mcr.microsoft.com/dotnet/sdk:10.0-alpine3.23-amd64 as build
WORKDIR /app
COPY Directory.*.props ./
COPY SpectBackend.ContainerMonitor/ SpectBackend.ContainerMonitor/
RUN dotnet publish SpectBackend.ContainerMonitor/SpectBackend.ContainerMonitor.csproj -o /app/out

FROM mcr.microsoft.com/dotnet/aspnet:10.0-alpine3.23-amd64 as runtime
RUN apk add --no-cache tzdata wget
WORKDIR /app
COPY --from=build /app/out /app
ENTRYPOINT [ "dotnet", "/app/SpectBackend.ContainerMonitor.dll" ]
