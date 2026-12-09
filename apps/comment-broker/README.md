# Comment Broker

![SPECT Logo](img/spect.svg "SPECT Logo")


## Description

Comment broker microservice for SPECT. It's using the Disqus API to fetch the comment data from their servers and also responsible for maintain WebSocket connections to get live data such as Vote, Type, and Post events.

The data is published to Kafka, and the set of live-streamed threads is also distributed via Redis. See the [consumer guide](docs/consumers.md) for topics, payloads and Redis keys, and the [changelog](CHANGELOG.md) for recent changes.

## Prerequisites 

* Docker
* mongoDB
* Redis
* Kafka

## Installation

```bash
$ pnpm install   # from the repo root (installs the whole workspace)
```

## Running the app

```bash
# development
$ pnpm start

# watch mode
$ pnpm start:dev

# production mode
$ pnpm start:prod
```

## Test

```bash
# unit tests
$ pnpm test

# test coverage
$ pnpm test:cov
```
