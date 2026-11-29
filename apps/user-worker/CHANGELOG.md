# Changelog

## Unreleased

### Added

- Disqus blocks (`disqusBlocked`, spect-entities 6.6.0): `SMALL` = 1 day, `MEDIUM` = 1 week, `LARGE` = 1 month, `MEGA` = indefinite. Backed by CQRS commands, queries and handlers (`handlers/disqus-block`).
  - `PUT /users/{userId}/disqus-block?type=` creates or replaces the block (case-insensitive type; re-blocking restarts the period). `DELETE /users/{userId}/disqus-block` lifts it. Both return the `User`, refresh the Redis cache entry and publish `disqus-block:{userId}:{type}` / `disqus-unblock:{userId}` on `spect:disqus-block-changed`. The owner's profile returns `400`.
  - `GET /users/{userId}/disqus-block` returns `{ userId, disqusBlocked }` or `404`. `GET /users/disqus-blocked?type=` lists blocked users, newest first.
  - Expiries are stored in the Redis sorted set `disqus-block-expiry` (score = expiry, epoch ms). Every replica polls it every 10 s and claims due entries with an atomic Lua script, so each expiry goes to exactly one replica. The unblock is a conditional MongoDB update (`disqusBlocked.until <= now`), so a stale or duplicate claim can't unblock a re-blocked user. Failed expiries are retried after 60 s.
  - At startup and hourly, one replica (lock `disqus-block-expiry:reconcile-lock`) re-adds missing expiries from MongoDB. This query has no index on `disqusBlocked.until`.
  - `disqusBlocked` is returned by the moderation endpoints, stored in the Redis user entry as `db`, and returned by `GET /search` and `POST /user`.
- `otherNames` on users. `PUT /users/{userId}/other-names` (JSON body `{ "name": "..." }`) adds a name and ignores duplicates case-insensitively. `DELETE /users/{userId}/other-names?name=` removes it, also case-insensitively. `otherNames` is returned by the moderation endpoints and stored in the Redis user entry as `on`.

### Changed

- `GET /search` ranks by match source first: custom name matches, then other names matches, then display name / username matches. Within a source, the keyword count and `lastSeen` ordering below still apply. Two new keyword indexes (`CN.<token>`, `ON.<token>`) are written with each cache entry. Run a full rebuild (`GET /rebuild/full`) after deploying; until then, existing users rank as display name / username matches.
- `GET /search` now picks the most recently active matching users first. Users are still ranked by how many search keywords they match, and ties are broken by `lastSeen`. Before this change, ties were broken in arbitrary order, so a one-word search returned random matches. The response format and its `lastSeen` sorting stay the same. Each cache write also stores the user's `lastSeen` in the `user-last-seen` sorted set, and the search reads it with a single `ZMSCORE` call (Redis 6.2 or later). The keyword lookups now go to Redis in one pipelined round-trip instead of one at a time. Run a full rebuild (`GET /rebuild/full`) once after deploying. Until then, users missing from the set rank last among equal matches.

## 2026-11-25.1

### Added

- User moderation endpoints, backed by `UserModerationDaoService` and CQRS commands, queries and handlers (`src/modules/user-manager/commands`, `queries`, `handlers/user-moderation`). `UserModerationController` dispatches through `CommandBus` and `QueryBus`, and every write refreshes the user's Redis cache entry via `RefreshUserCacheCommand`. Every route is documented in Swagger (`/docs`). The routes map from the migration spec's old paths to the new ones:

| Old path (migration spec) | New path |
|---|---|
| `PUT /api/users/{userId}/label?label=` | `PUT /users/{userId}/label?label=` |
| `DELETE /api/users/{userId}/label` | `DELETE /users/{userId}/label` |
| `PUT /api/users/{userId}/custom-name?customName=` | `PUT /users/{userId}/custom-name?customName=` |
| `DELETE /api/users/{userId}/custom-name` | `DELETE /users/{userId}/custom-name` |
| `GET /api/users/labels/{label}` | `GET /users/labels/{label}` |
| `PUT /api/users/{userId}/block` | `PUT /users/{userId}/block` |
| `DELETE /api/users/{userId}/unblock` | `DELETE /users/{userId}/unblock` |

- Label and custom-name changes refresh the user's Redis cache entry from the re-read document. Block and unblock do too, because the cache holds the blocked flag.
- The owner's profile (`278741749`) can't be blocked or unblocked. Those requests return `400`.
- Label and custom-name changes don't remove the old custom name from the keyword search sets. Search can still match the previous value until the user is re-queued.
- The update and the re-read are separate round trips, so they aren't atomic. A concurrent change between them can show up in the response.
- `GET /users/flagbotted` returns only the user IDs of flagged users, as `string[]`.
- `PUT /users/{userId}/flagbot` and `DELETE /users/{userId}/unflagbot` set and clear the `flagbot` flag and return the `User`. They publish `flagbot:{userId}` or `unflagbot:{userId}` on the Redis channel `spect:flagbot-changed`. The publish is logged, not thrown, so a Redis failure does not fail the request. The owner's profile returns `400`.
- Robot management at `/robots`, backed by `RobotDaoService` and CQRS commands, queries and handlers (`src/modules/user-manager/commands`, `queries`, `handlers/robot`). Every route is documented in Swagger (`/docs`).
  - `GET /robots` returns `DisqusCredential[]` (`apiKey`, `accessToken`, `secret`, `notes`) in storage order. `accessToken` is read from the stored `at` field.
  - `POST /robots?apiKey=&accessToken=&secret=&notes=` returns `204`. Omitted parameters are stored as `null`, and no `400` is returned.
  - `DELETE /robots?apiKey=` returns `204`, also when no robot has that `apiKey`.
- Duplicate `apiKey` values are allowed. The unique index on `apiKey` is removed from the `Robot` schema, and the app does not create the `robots` collection or its indexes.
- Robot changes are not published on Redis. The reactor reads robots from MongoDB on its next reload, which can take up to 10 minutes.
- `GET` returns `accessToken` and `secret` for every robot, and `POST` sends them in the query string. Restrict `/robots` at the network or gateway level.

### Changed

- `CacheController` is renamed to `UserController` and mounted at the root path instead of `/cache`. Endpoints move from `/cache/*` to `/*`, for example `POST /cache/user` is now `POST /user`. `GET /cache/search?searchFor=` is now `GET /search?keyword=&limit=`, where `limit` defaults to 10 and returns `IUserBasic[]` sorted by last seen, newest first.

## 2026-11-15.1

### Changed

- Upgraded `@ehog90/spect-entities` to 6.0.0, which merges the `BackfillProgress` and `OutdatedUsersSnapshot` schemas into `UserBackfillRun` (collection `user_backfill_runs`). Existing documents are not migrated automatically: rename `outdated_users_snapshots` with `db.outdated_users_snapshots.renameCollection('user_backfill_runs')` and drop `backfill_progress`.
- `BackfillProgressDataService` and `OutdatedUsersSnapshotDataService` are replaced by `UserBackfillRunDataService`. Each outdated users run is now one document, created before the count and keyed by `snapshotId`. It stores `totalUsers`, the user IDs and the processed, updated and failed counts. A cancelled run is stored with the `cancelled` status instead of `failed`.
- Service-owned index creation is removed; the schema declares its own indices.

## 2026-11-10.2

### Changed

- `POST /cache/user` reads all requested users with one Redis `MGET` instead of one `GET` per user. `RedisCacheService.getUser` is replaced by `getUsers`, which returns only the users found, as `[userId, user]` pairs.
- The cache rebuild (`GET /cache/rebuild/full` and `GET /cache/rebuild/last-hours`) reads users from MongoDB in batches of 500 and writes each batch to Redis in one `MULTI`/`EXEC`, instead of one round-trip per user. `updateUser` uses the same write path. A user whose cache entry can't be built is logged and skipped. If a batch's `EXEC` fails, every user in that batch is skipped and logged.

## 2026-11-10.1

### Changed

- Each outdated users run backfills every outdated user it finds. The random subselection of 10,000 to 20,000 users per run is removed, so `crypto.randomInt` is no longer used. The `total` in the progress messages and the logs is the number of outdated users found by the count.
- `DaoService.getOutdatedUsers` no longer takes a `limit` argument.
- A new `check_outdated_users` message cancels the outdated users run in progress. The cancelled run stops fetching users once its in-flight fetches finish, and it publishes no `completed` message. The new run waits for the cancelled one to stop before it starts, so their progress messages never interleave. The `🛑` log line marks a cancelled run.

## 2026-11-9.6

### Changed

- Each outdated users run backfills a random number of users between 10,000 and 20,000, picked with `crypto.randomInt`. If fewer users are outdated, all of them are backfilled. This limits the load on the Disqus API. The `total` in the progress messages and the logs is the number of users in the run.

## 2026-11-9.5

### Changed

- The outdated users check fetches users from Disqus ten at a time instead of one after another.
- The outdated users check publishes an `in_progress` message to `outdated_users_backfill_progress` after every processed user, instead of every 100. The messages are published one at a time, in completion order, so `processed` only grows. The 📊 log line is still written every 100 users.

## 2026-11-9.4

### Changed

- Users created from a comment (`updateUserStatistics`) are stored with `updated` set to `new Date(0)` instead of having no `updated` field. Existing users keep their `updated` value. The next outdated users check and comment-triggered refresh treat these users as outdated and fetch them from Disqus.

## 2026-11-9.3

### Added

- `KafkaModule` (global) and `KafkaService` provide the shared Kafka client for the service. `KafkaService.startConsumer` connects, subscribes, and runs a JSON consumer. `KafkaService.createProducer` creates a producer. Both use the same broker list, retry on connect, and kafkajs log mapping.

### Changed

- Each Kafka consumer now uses its own consumer group. The group ID is `KAFKA_CONSUMER_GROUP_ID` (default `spect-user-worker`), with an optional suffix:
  - Comment subscriber (`comments_raw`): `spect-user-worker` (unchanged, so its committed offsets are kept).
  - Outdated users consumer (`check_outdated_users`): `spect-user-worker-outdated-users`.
- Consumers that subscribe to different topics must not share a group. The group leader assigns partitions only for the topics it subscribed to, so a consumer that shared a group with another topic never received any partitions. `KafkaService.startConsumer` throws if a group ID is reused within the same process.
- The outdated users consumer starts with `fromBeginning: false`. A new group with no committed offset starts at the latest offset, so `check_outdated_users` messages published before the consumer first joined its group are not replayed. The next scheduled message (every 6 hours) triggers the run.
- Consumers log the partitions assigned on group join. A consumer with no assigned partitions logs a warning, which is the signal that it is not receiving messages.
- `outdated_users_backfill_progress` gains a `counting` status, published before the outdated users count runs. Its `total` is `null` until the count finishes. See the progress message documentation below.

## 2026-11-9.2

### Removed

- The Redis lock `lock:user-manager:outdated-users` is removed from the outdated users check. Each `check_outdated_users` message now starts a run unconditionally. A stale lock left by a crashed run used to make every later message a silent no-op, so the consumer appeared to ignore the topic. `RedisCacheService.tryAcquireLock` and `releaseLock` are removed with it.

## 2026-11-9.1

### Changed

- `OutdatedUsersCheckService` now publishes a Kafka message to the `check_outdated_users` topic instead of sending a REST request to the user-worker. `USER_WORKER_URL` and the `HttpModule` dependency are removed. `KafkaModule` is now imported by `UserWorkerModule`.
- The fixed message key `check_outdated_users` keeps commands on one partition (ordered) and makes the topic compactable.

### Consumer documentation — `check_outdated_users`

Topic `check_outdated_users` is a command topic: the comment broker publishes a message at `0,6,12,18` o'clock (UTC+2 by default, `OUTDATED_USERS_CRON_TZ`). The consumer (the user-worker) should process the message by checking and refreshing users whose data has not been updated within the last `hours` hours. In this service the consumer joins group `<KAFKA_CONSUMER_GROUP_ID>-outdated-users` (default `spect-user-worker-outdated-users`), separate from the comment subscriber's group.

**Important – process timeout**: processing a message may take up to 12 hours. If the consumer runs the work inline (inside the poll loop), it must set `max.poll.interval.ms` ≥ 43 200 000 (12 h) on the consumer group; otherwise Kafka will consider the consumer dead and re-deliver the message mid-run. The recommended pattern is to start the work asynchronously (fire-and-forget) in the message handler and acknowledge the message immediately, so `max.poll.interval.ms` can stay at its default.

Because every message is the same command, the topic may be configured with `cleanup.policy=compact` so only the most recently published command is retained.

```ts
type CheckOutdatedUsersMessage = {
  // Users last updated before this many hours ago should be refreshed.
  hours: number;
  // ISO 8601 timestamp of when the broker published the command.
  requestedAt: string;
};
```

JSON Schema (draft 2020-12):

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "CheckOutdatedUsersMessage",
  "type": "object",
  "required": ["hours", "requestedAt"],
  "additionalProperties": false,
  "properties": {
    "hours": { "type": "number", "exclusiveMinimum": 0 },
    "requestedAt": { "type": "string", "format": "date-time" }
  }
}
```

Example:

```json
{
  "hours": 24,
  "requestedAt": "2026-11-09T00:00:00.123Z"
}
```

Recommended consumer pattern:

1. Subscribe to `check_outdated_users`.
2. On every message, start the outdated-users check asynchronously (do not block the poll loop).
3. Acknowledge the message immediately and resume polling. Do not wait for the check to finish before calling `poll` again.
4. If using a framework that manages offsets automatically, ensure commits happen after acknowledgement, not after processing.

### Producer documentation — `outdated_users_backfill_progress`

Topic `outdated_users_backfill_progress` is a progress topic: the user-worker publishes a `counting` message before it counts the outdated users, a `started` message once the total is known, a message every 100 users processed, and a final `completed` message when the run completes. The fixed message key `outdated_users_backfill_progress` keeps all events on one partition (ordered) and makes the topic compactable—consumers interested only in the latest snapshot can use `cleanup.policy=compact`.

```ts
type OutdatedUsersBackfillProgressMessage = {
  // ISO 8601 timestamp of when the check started inside the worker.
  startedAt: string;
  // 'counting'    — emitted once before the outdated users are counted; total is null, processed/updated/failed are 0.
  // 'started'     — emitted once before any user is processed; total is set, processed/updated/failed are 0.
  // 'in_progress' — emitted every 100 processed users.
  // 'completed'   — emitted once after the last user; processed === updated + failed.
  status: 'counting' | 'started' | 'in_progress' | 'completed';
  // Total number of outdated users found in the run. null while counting.
  total: number | null;
  // Number of users processed so far (updated + failed).
  processed: number;
  // Number of users successfully refreshed from Disqus.
  updated: number;
  // Number of users whose Disqus fetch failed (skipped, retried on the next run).
  failed: number;
};
```

JSON Schema (draft 2020-12):

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "OutdatedUsersBackfillProgressMessage",
  "type": "object",
  "required": ["startedAt", "status", "total", "processed", "updated", "failed"],
  "additionalProperties": false,
  "properties": {
    "startedAt": { "type": "string", "format": "date-time" },
    "status": { "type": "string", "enum": ["counting", "started", "in_progress", "completed"] },
    "total": { "type": ["integer", "null"], "minimum": 0 },
    "processed": { "type": "integer", "minimum": 0 },
    "updated": { "type": "integer", "minimum": 0 },
    "failed": { "type": "integer", "minimum": 0 }
  }
}
```

Example sequence for a run that processes 250 users (240 updated, 10 failed):

```json
{ "startedAt": "2026-11-09T06:00:01.000Z", "status": "counting",    "total": null, "processed":   0, "updated":   0, "failed":  0 }
{ "startedAt": "2026-11-09T06:00:01.000Z", "status": "started",     "total": 250, "processed":   0, "updated":   0, "failed":  0 }
{ "startedAt": "2026-11-09T06:00:01.000Z", "status": "in_progress", "total": 250, "processed": 100, "updated":  95, "failed":  5 }
{ "startedAt": "2026-11-09T06:00:01.000Z", "status": "in_progress", "total": 250, "processed": 200, "updated": 190, "failed": 10 }
{ "startedAt": "2026-11-09T06:00:01.000Z", "status": "completed",   "total": 250, "processed": 250, "updated": 240, "failed": 10 }
```

---

* **2026-11-07-1**: Added `POST /user-manager/check-outdated-users`.
* **2026-11-07-2**: `check-outdated-users` refreshes users less often the longer they have not been seen.
* **2026-11-07-3**: Comment-triggered refresh fetches a user from Disqus at most once every 24 hours. The Redis marker `user-fetched:{userId}` is checked first; on a miss or Redis outage the saved `updated` date decides, so the database is still the source of truth. `update-one-user` now goes through the same fetch path and sets the marker.
  * **Multiple replicas**: the worker can run on several replicas. Data stays correct: the outdated users batch runs on one replica at a time (Redis lock), and `lastSeen` and `kw` writes are atomic. Known limits:
    * The marker is checked and then written, not atomically. Two replicas that both miss it can fetch the same user in the same window (the fetch duration), which calls Disqus twice and pushes two `bh` snapshots. Nothing is lost.
    * The 60-second comment debounce is in memory per replica, so the same user can be scheduled on two replicas.
    * The outdated users lock is released with a plain `DEL`, without checking the owner. If a run outlives its 6-hour TTL, another replica can take the lock and the two runs overlap.
    * While Redis is unavailable, every replica falls back to the `updated` check. This is correct but makes more Disqus calls.
  * A per-user fetch lock would close the first two points. It is not implemented yet.
* **2026-11-07-4**: Date handling uses the Temporal API instead of `moment`, and `moment` is removed as a dependency. No endpoint, request, or response changes. A comment whose `time` is not a valid date now throws during the date conversion, where it previously produced `NaN`.
* **2026-11-07-5**: `@ehog90/spect-entities` is 5.2.0. That version only exports the package root, so all imports use `@ehog90/spect-entities` instead of the `/mongo`, `/user` and `/redis` subpaths. Each successful Disqus fetch sets `bm` to the latest benchmark and appends it to `bh`, which keeps one entry per UTC day: a later save on the same day replaces the earlier entry. The update is a single pipeline write on the document, so replicas don't lose entries.
* **2026-11-07-6**: Fixes the `bh` pipeline update, which failed on every refresh with `Cannot pass an array to query updates unless the updatePipeline option is set`. The option is now passed; MongoDB 4.4 supports this pipeline. The per-day rule now covers the whole array: the save keeps only the latest entry per UTC day, so existing duplicate days are compacted when that user is next saved. Users who are not refreshed keep their old `bh` until then.
