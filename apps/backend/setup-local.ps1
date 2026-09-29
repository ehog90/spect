$ErrorActionPreference = 'Stop'

$mongoDataPath = 'X:\mongo_4.4'
$mongoContainer = 'spect-mongo'
$kafkaContainer = 'spect_kafka'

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

Ensure-Container $kafkaContainer {
    docker run -d `
        --name $kafkaContainer `
        --publish 9094:9094 `
        --volume spect-kafka-data:/var/lib/kafka/data `
        --restart unless-stopped `
        --env CLUSTER_ID=4L6g3nShT-eMCtK--X86sw `
        --env KAFKA_NODE_ID=1 `
        --env KAFKA_PROCESS_ROLES=broker,controller `
        --env KAFKA_LISTENERS=PLAINTEXT://:9094,CONTROLLER://:9093 `
        --env KAFKA_ADVERTISED_LISTENERS=PLAINTEXT://localhost:9094 `
        --env KAFKA_LISTENER_SECURITY_PROTOCOL_MAP=PLAINTEXT:PLAINTEXT,CONTROLLER:PLAINTEXT `
        --env KAFKA_INTER_BROKER_LISTENER_NAME=PLAINTEXT `
        --env KAFKA_CONTROLLER_LISTENER_NAMES=CONTROLLER `
        --env KAFKA_CONTROLLER_QUORUM_VOTERS=1@localhost:9093 `
        --env KAFKA_LOG_DIRS=/var/lib/kafka/data `
        --env KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR=1 `
        --env KAFKA_TRANSACTION_STATE_LOG_REPLICATION_FACTOR=1 `
        --env KAFKA_TRANSACTION_STATE_LOG_MIN_ISR=1 `
        --env KAFKA_GROUP_INITIAL_REBALANCE_DELAY_MS=0 `
        apache/kafka:4.1.1
}

docker ps --filter "name=^/$mongoContainer$" --filter "name=^/$kafkaContainer$"