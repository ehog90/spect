FROM mcr.microsoft.com/dotnet/sdk:10.0-alpine3.23-amd64 as build
WORKDIR /app
COPY . .
RUN dotnet restore
RUN dotnet publish -o /app/out

FROM mcr.microsoft.com/dotnet/runtime:10.0-alpine3.23-amd64 as runtime
WORKDIR /app
COPY --from=build /app/out /app
ENTRYPOINT [ "dotnet", "/app/SpectMediaConverter.dll" ]
