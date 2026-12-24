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
$ pnpm install   # in the repo root: installs the whole workspace
```

## Configuration

Blocking and unblocking users on Disqus needs `REGOR_DISQUS_API_KEY`, `REGOR_DISQUS_API_SECRET` and `REGOR_DISQUS_ACCESS_TOKEN`. Docker Compose passes them in from `.env` next to `compose.yaml`; when running the worker outside Compose, set them in the shell. Without them, these calls fail.

## Running the app

```bash
# development
$ pnpm start

# watch mode
$ pnpm start:dev

# production mode
$ pnpm start:prod
```

## API

API version `2026-11-07-6` (Scalar API reference: `http://<host>:6525/docs`). Version history is in [CHANGELOG.md](./CHANGELOG.md).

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
| `GET` | `/users/labels/{label}` | `User[]` |
| `PUT` | `/users/{userId}/block` | `User` |
| `DELETE` | `/users/{userId}/unblock` | `User` |

* A missing user returns `404` with an empty body. Block and unblock on the owner's profile return `400`.
* A missing `label` or `customName` query parameter returns `400`.
* `label` is stored lower-case. `customName` is stored as sent.
* `GET /users/labels/{label}` takes `excludedUserId`, `includeHourlyStat`, `includeForumActivity` and `includeBenchmarkHistory` (all default to `false`). Unknown labels return `200` with `[]`.

The routes were `/api/users/...` in the migration spec. This service mounts them at `/users/...`. See [CHANGELOG.md](./CHANGELOG.md).

### Flagbot

A flagbot marks a user so the reactor (`SpectBackend.Reactor`) reports every new comment of that user with each robot (see [Robots](#robots)). The flag is stored on the user's document in the `users` collection as `flagbot`.

| Method | Route | Returns |
|---|---|---|
| `PUT` | `/users/{userId}/flagbot` | `User` with `flagbot: true` |
| `DELETE` | `/users/{userId}/unflagbot` | `User` with `flagbot: false` |
| `GET` | `/users/flagbotted` | `string[]` (user IDs, in storage order) |

* `PUT` and `DELETE` are idempotent. Setting a flag that is already set succeeds and publishes again.
* A missing user returns `404`, but the Redis message is still published, which causes a harmless reactor reload. Users are not created.
* Flagbot and unflagbot on the owner's profile return `400`.
* `PUT` and `DELETE` publish `flagbot:{userId}` or `unflagbot:{userId}` on the Redis channel `spect:flagbot-changed`, so the reactor reloads its list straight away. A failed publish is logged and does not fail the request. The reactor also reloads every 10 minutes and after a Redis reconnect.
* The reactor takes its flagbotted user IDs from `GET /users/flagbotted`, not from the flagbot publish. It keeps its previous list if that call fails.
* `GET /users/flagbotted` returns only the `userId` of each user whose `flagbot` flag is set. It returns `200` with `[]` when no user is flagged, and takes no parameters.
* These routes have no authentication. Restrict them at the network or gateway level.

### Robots

`/robots` manages the Disqus credentials of the robot accounts, stored in the `robots` collection. The reactor reads this list from MongoDB on its next reload (flagbot change, Redis reconnect, or every 10 minutes), so a robot added or removed here takes effect up to 10 minutes later. Robot changes are not published on Redis.

| Method | Route | Parameters | Returns |
|---|---|---|---|
| `GET` | `/robots` | - | `DisqusCredential[]` |
| `POST` | `/robots` | query: `apiKey`, `accessToken`, `secret`, `notes` | `204` |
| `DELETE` | `/robots?apiKey=` | query: `apiKey` | `204` |

`DisqusCredential` is `{ apiKey, accessToken, secret, notes }`. `accessToken` is stored in the `at` field.

* All parameters are query parameters. Omitted parameters are stored as `null`, and no `400` is returned.
* `POST` does not check `apiKey`. Sending the same `apiKey` twice stores two documents, and the reactor reports with that robot twice. `DELETE` removes one document per call, and returns `204` even when no robot matches.
* The schema's unique index on `apiKey` is removed, and the app does not create the `robots` collection.
* `GET` returns `accessToken` and `secret` for every robot. `POST` sends them in the query string, so they can appear in proxy and access logs. Restrict `/robots` at the network or gateway level.

## Test


```bash
# unit tests
$ pnpm test

# test coverage
$ pnpm test:cov
```
