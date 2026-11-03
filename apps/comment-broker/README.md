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
$ npm install
```

## Running the app

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Test

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```
