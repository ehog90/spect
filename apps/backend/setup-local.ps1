$ErrorActionPreference = 'Stop'

$mongoDataPath = 'X:\mongo_4.4'
$mongoContainer = 'spect-mongo'
$redpandaContainer = 'spect-redpanda'

function Ensure-Container {
    param(
        [string]$Name,
        [scriptblock]$CreateCommand
    )

    docker container inspect $Name *> $null
    if ($LASTEXITCODE -eq 0) {
        $running = docker inspect --format '{{.State.Running}}' $Name
        if ($running -ne 'true') {
            docker start $Name | Out-Host
        }
        return
    }

    & $CreateCommand
    if ($LASTEXITCODE -ne 0) {
        throw "Unable to create container '$Name'."
    }
}

if (-not (Test-Path -LiteralPath $mongoDataPath)) {
    New-Item -ItemType Directory -Path $mongoDataPath -Force | Out-Null
}

Ensure-Container $mongoContainer {
    docker run -d `
        --name $mongoContainer `
        --publish 27017:27017 `
        --volume "${mongoDataPath}:/data/db" `
        --restart unless-stopped `
        --health-cmd "mongo --eval db.adminCommand('ping')" `
        --health-interval 10s `
        --health-timeout 5s `
        --health-retries 5 `
        --health-start-period 30s `
        mongo:4.4.6
}

Ensure-Container $redpandaContainer {
    docker run -d `
    --name $redpandaContainer `
        --publish 9094:9094 `
    --volume spect-redpanda-data:/var/lib/redpanda/data `
    --memory 300m `
        --restart unless-stopped `
    docker.redpanda.com/redpandadata/redpanda:latest `
    redpanda start `
    --mode dev-container `
    --smp 1 `
    --memory 300M `
    --reserve-memory 0M `
    --overprovisioned `
    --node-id 0 `
    --kafka-addr 0.0.0.0:9094 `
    --advertise-kafka-addr localhost:9094
}

docker ps --filter "name=^/$mongoContainer$" --filter "name=^/$redpandaContainer$"