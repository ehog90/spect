FROM mcr.microsoft.com/dotnet/sdk:8.0.203-alpine3.19-amd64 as build
WORKDIR /app
COPY . .
RUN dotnet restore
RUN dotnet publish -o /app/spect-backend

FROM mcr.microsoft.com/dotnet/aspnet:8.0.3-alpine3.19-amd64 as runtime
RUN apk add --no-cache tzdata
WORKDIR /app
COPY --from=build /app/spect-backend /app
ENTRYPOINT [ "dotnet", "/app/SpectBackend.dll" ]
