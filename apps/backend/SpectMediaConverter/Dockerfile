FROM mcr.microsoft.com/dotnet/sdk:10.0-alpine3.23-amd64 as build
WORKDIR /app
COPY Directory.*.props ./
COPY SpectMediaConverter/ SpectMediaConverter/
RUN dotnet publish SpectMediaConverter/SpectMediaConverter.csproj -o /app/out

FROM mcr.microsoft.com/dotnet/aspnet:10.0-alpine3.23-amd64 as runtime
RUN apk add --no-cache wget
WORKDIR /app
COPY --from=build /app/out /app
ENTRYPOINT [ "dotnet", "/app/SpectMediaConverter.dll" ]
