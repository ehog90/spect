FROM mcr.microsoft.com/dotnet/sdk:7.0.401-alpine3.18-amd64 as build
WORKDIR /app
COPY . .
RUN dotnet restore
RUN dotnet publish -o /app/spect-backend

FROM mcr.microsoft.com/dotnet/aspnet:7.0.11-alpine3.18-amd64 as runtime
RUN apk add --no-cache tzdata
WORKDIR /app
COPY --from=build /app/spect-backend /app
ENTRYPOINT [ "dotnet", "/app/SpectBackend.dll" ]
