FROM mcr.microsoft.com/dotnet/sdk:8.0.402-alpine3.20-amd64 as build
WORKDIR /app
COPY . .
RUN dotnet restore
RUN dotnet publish -o /app/spect-backend

FROM mcr.microsoft.com/dotnet/aspnet:8.0.8-alpine3.20-amd64 as runtime
RUN apk add --no-cache tzdata
WORKDIR /app
COPY --from=build /app/spect-backend /app
ENTRYPOINT [ "dotnet", "/app/SpectBackend.dll" ]
