# User Worker

![SPECT Logo](img/spect.svg "SPECT Logo")

## Description

User worker microservice for SPECT. It's for maintaining the user data and for enhance the search speed among Disqus users.

## Prerequisites 

* Docker
* mongoDB
* Redis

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

## API

API version `2026-11-07-1` (Swagger UI: `http://<host>:6525/docs`).

### Check outdated users

`POST /user-manager/check-outdated-users?hours=24`

Re-fetches from Disqus every user not updated within `hours` (never-updated users included; `DELETED` users are skipped), saves them, and refreshes their Redis cache entries.

* `hours`: optional integer, default `24`, minimum `1`.
* `202 Accepted`: the run started in the background. Body: `{ "status": "started", "hours": 24 }`.
* `400 Bad Request`: `hours` is missing a valid integer or is below `1`.
* `409 Conflict`: a run is already active on any replica. The lock is stored in Redis under `lock:user-manager:outdated-users` and is released when the run ends. It expires after 6 hours if the owning replica dies mid-run.

Progress is written to the worker logs (`🔄` start, `✅` completion, `❌` failure).

From inside the Docker network, the worker is reachable at `http://spect-user-worker:6525`:

```bash
curl -X POST "http://spect-user-worker:6525/user-manager/check-outdated-users?hours=24"
```

#### Changelog

* **2026-11-07-1**: Added `POST /user-manager/check-outdated-users`.

## Test

```bash
# unit tests
$ npm run test

# test coverage
$ npm run test:cov
```
