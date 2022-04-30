FROM mcr.microsoft.com/dotnet/sdk:6.0.202-alpine3.15 AS build-env

WORKDIR /app

RUN apk add --no-cache tzdata

COPY *.csproj ./
RUN dotnet restore

COPY . ./
RUN dotnet publish -c Release -o out

FROM mcr.microsoft.com/dotnet/aspnet:6.0.4-alpine3.15
WORKDIR /app
RUN apk add --no-cache tzdata
COPY --from=build-env /app/out .

CMD sleep 20 && dotnet SpectBackend.dll