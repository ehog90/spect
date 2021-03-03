FROM mcr.microsoft.com/dotnet/sdk:5.0-alpine AS build-env

WORKDIR /app

RUN apk add --no-cache tzdata

COPY *.csproj ./
RUN dotnet restore

COPY . ./
RUN dotnet publish -c Release -o out

FROM mcr.microsoft.com/dotnet/aspnet:5.0-alpine
WORKDIR /app
RUN apk add --no-cache tzdata
COPY --from=build-env /app/out .
ENTRYPOINT ["dotnet", "SpectBackend.dll"]