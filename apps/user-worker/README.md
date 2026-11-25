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

API version `2026-11-07-6` (Swagger UI: `http://<host>:6525/docs`). Version history is in [CHANGELOG.md](./CHANGELOG.md).

### Check outdated users

`POST /user-manager/check-outdated-users?hours=24`

Re-fetches from Disqus the users whose last update is too old (`DELETED` users are skipped), saves them, and refreshes their Redis cache entries. How old depends on when the user was last seen (`lastSeen`):

| Last seen | Outdated when not updated for |
|---|---|
| within 30 days | `hours` |
| 30–180 days ago | 7 days |
| over 180 days ago, or never | 30 days |

A tier is never refreshed more often than `hours`. Never-updated users are always included.

* `hours`: optional integer, default `24`, minimum `1`.
* `202 Accepted`: the run started in the background. Body: `{ "status": "started", "hours": 24 }`.
* `400 Bad Request`: `hours` is missing a valid integer or is below `1`.

Each run backfills every outdated user it finds. Users are fetched from Disqus ten at a time. Each processed user publishes one progress message to `outdated_users_backfill_progress`, one message at a time, in completion order. A new `check_outdated_users` message cancels the run in progress: the cancelled run fetches no more users and publishes no `completed` message. The new run starts once the cancelled one has stopped.

Progress is written to the worker logs: `🔄` start with the number of users to backfill, `📊` progress every 100 processed users (`processed/total`, updated and skipped counts), and `✅` completion with the final counts. `🛑` marks a cancelled run and `❌` marks a failed run.

From inside the Docker network, the worker is reachable at `http://spect-user-worker:6525`:

```bash
curl -X POST "http://spect-user-worker:6525/user-manager/check-outdated-users?hours=24"
```

#### Daily status check on comments

When a user comments, the worker refreshes the user from Disqus at most once every 24 hours, about 60 seconds after their last comment. Redis marks a fetched user under `user-fetched:{userId}` (24-hour TTL); when the marker is missing or Redis is unavailable, the saved `updated` date decides. The marker is also set by the outdated users check and by `GET /user-manager/update-one-user`.

### User moderation

Endpoints that change moderation metadata on a user. Each one re-reads the user after the update and returns the `User` object (camelCase). Changing a label or custom name also refreshes the user's Redis cache entry, and so does block and unblock.

| Method | Route | Returns |
|---|---|---|
| `PUT` | `/users/{userId}/label?label=` | `User` |
| `DELETE` | `/users/{userId}/label` | `User` |
| `PUT` | `/users/{userId}/custom-name?customName=` | `User` |
| `DELETE` | `/users/{userId}/custom-name` | `User` |
| `GET` | `/users/labels/{label}` | `User[]` |
| `GET` | `/users/flagbotted` | `string[]` (user IDs) |
| `PUT` | `/users/{userId}/block` | `User` |
| `DELETE` | `/users/{userId}/unblock` | `User` |
| `PUT` | `/users/{userId}/flagbot` | `User` |
| `DELETE` | `/users/{userId}/unflagbot` | `User` |

* A missing user returns `404` with an empty body. Block, unblock, flagbot and unflagbot on the owner's profile return `400`.
* A missing `label` or `customName` query parameter returns `400`.
* `label` is stored lower-case. `customName` is stored as sent.
* `GET /users/labels/{label}` takes `excludedUserId`, `includeHourlyStat`, `includeForumActivity` and `includeBenchmarkHistory` (all default to `false`). Unknown labels return `200` with `[]`.
* `GET /users/flagbotted` returns only the `userId` of each user whose `flagbot` flag is set, as a JSON array of strings. It returns `200` with `[]` when no user is flagged. It takes no parameters.
* `PUT /users/{userId}/flagbot` and `DELETE /users/{userId}/unflagbot` set and clear the `flagbot` flag. Both are idempotent and publish `flagbot:{userId}` or `unflagbot:{userId}` on the Redis channel `spect:flagbot-changed`, so the reactor reloads its list. The publish runs even when no user matches the `userId`. A failed publish is logged and does not fail the request. The reactor also reloads every 10 minutes and after a Redis reconnect.
* Flagbot routes have no authentication. Restrict them at the network or gateway level.

The routes were `/api/users/...` in the migration spec. This service mounts them at `/users/...`. See [CHANGELOG.md](./CHANGELOG.md).

## Test


```bash
# unit tests
$ npm run test

# test coverage
$ npm run test:cov
```
