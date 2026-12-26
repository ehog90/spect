# Changelog

## 2026-12-26.2

### Changed

- The live stream audit is stored with short names, like the rest of `threads`: `streamingTimeWindows: [{ from, to }]` is now `sw: [{ f, t }]`. Documents written by 2026-12-26.1 need a one-off migration. The Thread API still returns `streamingTimeWindows` with `from` and `to`.

## 2026-12-26.1

### Added

- Live stream audit: the comment broker records when it streamed each thread in the new `streamingTimeWindows` field of the `threads` documents, as `[{ "from": Date, "to": Date }]` (UTC). A window starts when the stream connects and ends when it disconnects or is stopped; a reconnect starts a new window.
- While a stream is open, `to` advances about once a minute, so it stays accurate to about a minute after a crash. A thread without a saved document is skipped until the processor saves it, so a stream that ends before that is not recorded.
- The comment broker now needs write access to `threads`.

## 2026-11-15.1

### Changed

- The `OutdatedUsersCheckService` cron expression is now read from `OUTDATED_USERS_CRON` (default `30 11,23 * * *`). The `check_outdated_users` command is published at `11:30` and `23:30` o'clock instead of once a day at `22:00`. The timezone is still `OUTDATED_USERS_CRON_TZ` (default `Europe/Budapest`).

## 2026-11-10.1

### Changed

- `OutdatedUsersCheckService` now publishes the `check_outdated_users` command once a day at `22:00` o'clock (cron `0 22 * * *`) instead of four times a day at `0:00, 6:00, 12:00, 18:00`. The timezone is still `OUTDATED_USERS_CRON_TZ` (default `Europe/Budapest`).

## 2026-11-9.1

### Changed

- `OutdatedUsersCheckService` now publishes a Kafka message to the `check_outdated_users` topic instead of sending a REST request to the user-worker. `USER_WORKER_URL` and the `HttpModule` dependency are removed. `KafkaModule` is now imported by `UserWorkerModule`.
- The fixed message key `check_outdated_users` keeps commands on one partition (ordered) and makes the topic compactable.

### Consumer documentation

Topic `check_outdated_users` is a command topic: the comment broker publishes a message at `0:00, 6:00, 12:00, 18:00` o'clock (UTC+2 by default, `OUTDATED_USERS_CRON_TZ`). The consumer (the user-worker) should process the message by checking and refreshing users whose data has not been updated within the last `hours` hours.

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

## 2026-11-8.1

### Added

- Kafka topic `recent_active_users`: the users who recently commented, for every forum, in one message. Each message is the whole dataset, so consumers replace their entire state with every message. The message is published when a new comment changes the dataset (debounced: at most one publish per second per batch of comments), and by a sweep every minute, which publishes it again when users age out of the window. After a broker (re)start, the first sweep publishes the current dataset, even if empty. Failed publishes are retried on the next sweep.
- `ActiveUsersModule` (`src/modules/active-users/`) with `RecentActiveUsersService` and `NewCommentActiveUsersHandler`. The handler listens to `NewCommentEvent`, so live comments and backfilled comments are both counted.
- `RECENT_ACTIVE_USERS_MINUTES` sets the activity window in minutes (default `15`). Other values fall back to the default.
- Internal state (not for consumers): Redis sorted set `AU_ACTIVE_USERS`, member `[forumId, userId]` as JSON, score = latest activity in epoch ms. Activity only moves forward: an older comment never overwrites a newer time.

### Consumer documentation

Topic `recent_active_users` uses the fixed key `recent_active_users`, so every message is the latest state of the whole dataset. The topic must be configured with `cleanup.policy=compact`, so a new consumer always finds the current state as the last message. Consumers should not treat the topic as an event log, and they do not need Redis.

```ts
type RecentActiveUsersMessage = {
  // Activity window the snapshot covers, in minutes.
  windowMinutes: number;
  // Every forum with at least one active user in the window, sorted by forumId.
  forums: {
    forumId: string;
    // Users of this forum active in the window, sorted by lastActiveAt descending, then userId ascending.
    users: { userId: string; lastActiveAt: string }[];
  }[];
  // ISO 8601 timestamp of when the message was published.
  updatedAt: string;
};
```

JSON Schema (draft 2020-12):

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "RecentActiveUsersMessage",
  "type": "object",
  "required": ["windowMinutes", "forums", "updatedAt"],
  "additionalProperties": false,
  "properties": {
    "windowMinutes": { "type": "number", "exclusiveMinimum": 0 },
    "forums": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["forumId", "users"],
        "additionalProperties": false,
        "properties": {
          "forumId": { "type": "string" },
          "users": {
            "type": "array",
            "items": {
              "type": "object",
              "required": ["userId", "lastActiveAt"],
              "additionalProperties": false,
              "properties": {
                "userId": { "type": "string" },
                "lastActiveAt": { "type": "string", "format": "date-time" }
              }
            }
          }
        }
      }
    },
    "updatedAt": { "type": "string", "format": "date-time" }
  }
}
```

Example:

```json
{
  "windowMinutes": 15,
  "forums": [
    {
      "forumId": "example-forum",
      "users": [
        { "userId": "user-42", "lastActiveAt": "2026-11-08T11:58:10.000Z" },
        { "userId": "user-7", "lastActiveAt": "2026-11-08T11:50:03.000Z" }
      ]
    }
  ],
  "updatedAt": "2026-11-08T12:00:01.000Z"
}
```

Recommended consumer pattern:

1. Subscribe to `recent_active_users`. A new consumer group reading from the beginning receives the latest message, which is the whole dataset.
2. On every message, replace the whole stored state with `forums`. A forum missing from the message has no active users. An empty `forums` array means no user is active.
3. Use `lastActiveAt` for ordering or "active within X minutes" filters; `users` is already sorted.
4. A user leaves `users` once their latest activity is older than `windowMinutes`. The broker republishes the dataset within about one minute of that, so consumers need no expiry logic of their own.

### Changed

- `docs/consumers.md` lists the `recent_active_users` topic and links to this entry.

## 2026-11-7.1

### Added

- `UserWorkerModule` (`src/modules/user-worker/`) with `OutdatedUsersCheckService`. A `@Cron` job runs daily at 01:00 and calls `POST {USER_WORKER_URL}/user-manager/check-outdated-users?hours=24` on the user-worker. `202` is logged as started, `409` (a run is already active) is logged as a warning and skipped, and other failures are logged as errors without stopping the process.
- `USER_WORKER_URL` (default `http://localhost:6525`) sets the user-worker base URL. `OUTDATED_USERS_CRON_TZ` sets the cron timezone (default `Europe/Budapest`).

## 2026-11-4.3

### Changed

- TypeScript target raised to `es2025` in `tsconfig.json`. `useDefineForClassFields` is set to `false` so class fields keep the legacy semantics that NestJS dependency injection relies on.
- Vitest transform (`vitest.config.ts`, `unplugin-swc`) targets `esnext`, with `useDefineForClassFields: false`. SWC does not accept `es2025` as a target name yet, and `esnext` is its newest option.
- Vitest globals are enabled (`globals: true`). Spec files no longer import `describe`, `it`, `expect`, `beforeEach`, `afterEach`, or `vi` from `vitest`. Only the `Mock` type is still imported.
- `tsconfig.json` excludes spec files and `vitest.config.ts`, so `nest build` never sees them.
- Vitest `hookTimeout` and `testTimeout` raised to 30 seconds. Cold module imports on the WSL mount can exceed the 10-second default when test files run in parallel.

### Added

- `tsconfig.spec.json`: type-checks the spec files and `vitest.config.ts` with `vitest/globals` types (`noEmit`, `skipLibCheck`). Run it with `npx tsc -p tsconfig.spec.json`.

### Fixed

- `backfill.service.spec.ts` passes explicit no-op implementations to the mocked `Logger` methods, which Vitest 5 types require.

## 2026-11-4.2

### Changed

- NestJS upgraded to 12 (`@nestjs/core`, `common`, `platform-express`, `testing`, `cqrs`, `mongoose`, `schedule`, `swagger`, `axios`, `cli`, `schematics`). Minimum Node.js is now 20.19; the project runs on the version pinned in `.nvmrc`.
- Mongoose upgraded from 8 to 9 (`9.11.4`).
- `@ehog90/spect-entities` upgraded to `^4.0.0`, which supports `@nestjs/mongoose` 12 and Mongoose 9. The `overrides` workaround for the old peer range has been removed.
- TypeScript upgraded to 6 and `@types/node` to 26. `tsconfig.json` sets `strict: false` and no longer uses the deprecated `baseUrl`.
- `tsconfig.build.json` sets `rootDir: ./src` and excludes spec files and `vitest.config.ts` from the build.
- `nest-cli.json` sets `deleteOutDir: true`, replacing the `rimraf` prebuild step.
- Unit tests moved from Jest to Vitest (`vitest.config.ts`, SWC via `unplugin-swc` for decorator metadata). Commands are unchanged: `npm test`, `npm run test:watch`, `npm run test:cov`, `npm run test:debug`. Failing DI specs now provide their dependencies.
- Linting moved from ESLint to oxlint (`.oxlintrc.json`). `npm run lint` runs `oxlint --fix src`.
- Git hooks moved from Husky and lint-staged to lefthook (`lefthook.yml`). Staged `src/**/*.ts` files are linted with oxlint and formatted with Prettier on commit. `npm install` installs the hooks through the `prepare` script.
- `Dockerfile`: the build stage runs `npm ci --ignore-scripts`, so `lefthook install` is not run inside the image (it needs a git repository).
- `axios` is a direct dependency (`^1.21.0`), so `@nestjs/axios` no longer picks up an older nested copy.

### Removed

- Dependencies: `jest`, `ts-jest`, `@types/jest`, the ESLint packages (and `.eslintrc.js`), `husky` (and `.husky/`), `lint-staged`, `ts-loader`, `ts-node`, `tsconfig-paths`, `rimraf`, `supertest`, `@types/supertest`.
- The `test:e2e` script, `test/jest-e2e.json`, and the e2e test. The project had no e2e tests, so the README e2e section is also gone.

## 2026-11-4.1

### Added

- Kafka topic `backfill_progress`: progress reporting for backfills. A message is published when a backfill starts, whenever a forum has finished (with its comment count), and once more when the backfill completes or fails. Each message is a full snapshot (backfill status, per-forum comment counts, totals, timestamps, error). Consumer guide: [docs/consumers.md](docs/consumers.md#backfill-progress).
- `GET /backfill/status` returns whether a backfill is running and the latest progress snapshot (`{ running, progress }`, `progress` is `null` if no backfill ran since startup).
- `BackfillService` (`src/modules/scheduler/services/backfill/backfill.service.ts`) owns the backfill logic and state.
- JSON Schema for the `backfill_progress` Kafka message (`BackfillProgressMessage`):

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "BackfillProgressMessage",
  "type": "object",
  "required": [
    "backfillId",
    "status",
    "hours",
    "startedAt",
    "earliestTime",
    "updatedAt",
    "finishedAt",
    "forumsTotal",
    "forumsCompleted",
    "totalComments",
    "forums",
    "error"
  ],
  "additionalProperties": false,
  "properties": {
    "backfillId": {
      "type": "string",
      "description": "Unique ID (UUID) of the backfill run. Equals the backfillId returned by the HTTP request."
    },
    "status": {
      "enum": ["started", "in_progress", "completed", "failed"],
      "description": "started: accepted, forums not loaded yet. in_progress: forums are being fetched. completed / failed: terminal states."
    },
    "hours": {
      "type": "number",
      "description": "Effective lookback in hours (after clamping to the comment cache window)."
    },
    "startedAt": { "type": "string", "format": "date-time" },
    "earliestTime": {
      "type": "string",
      "format": "date-time",
      "description": "Comments older than this are not backfilled."
    },
    "updatedAt": {
      "type": "string",
      "format": "date-time",
      "description": "When this message was produced."
    },
    "finishedAt": {
      "type": ["string", "null"],
      "format": "date-time",
      "description": "Set in the terminal states (completed / failed), otherwise null."
    },
    "forumsTotal": { "type": "integer", "minimum": 0 },
    "forumsCompleted": { "type": "integer", "minimum": 0 },
    "totalComments": {
      "type": "integer",
      "minimum": 0,
      "description": "Sum of the comment counts of the completed forums."
    },
    "forums": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["forumId", "count", "completed"],
        "additionalProperties": false,
        "properties": {
          "forumId": { "type": "string" },
          "count": {
            "type": "integer",
            "minimum": 0,
            "description": "Comments obtained for the forum. 0 until completed is true."
          },
          "completed": { "type": "boolean" }
        }
      }
    },
    "error": {
      "type": ["string", "null"],
      "description": "Error message when status is failed, otherwise null."
    }
  }
}
```

### Removed

- Redis hash `LIVE_THREADS` (and `RedisCacheService.setLiveThreads` / `getLiveThreads`). Other services do not read Redis data, so live threads are now distributed through the Kafka topic `live_threads` only. The message format is unchanged. The snapshot is no longer refreshed on every scheduler tick; it is published on changes (and retried after a failed publish). Configure the topic with `cleanup.policy=compact` so new consumers can read the latest snapshot.

### Changed

- Backfill: `GET /backfill/backfill?hours=N` no longer blocks the HTTP request. It validates the input and responds immediately with `202 Accepted` and `{ backfillId, startTime, earliestTime }`; the backfill runs in the background. Previously the response was held until every forum was fetched and returned the per-forum counts, which are now published to `backfill_progress`.
- Only one backfill can run at a time. While one is in progress, further requests are rejected with `409 Conflict`. Backfilling is enabled again when the run completes or fails.
- `hours` must now be a positive number, otherwise `400 Bad Request` is returned.
- A failure in the background run (e.g. Disqus API error) is logged and reported as a `failed` message; Kafka publish errors never abort a backfill.
- The `backfill_progress` topic must exist on the cluster (or topic auto-creation must be enabled).

## 2026-11-4

### Changed

- Live stream selection now favors the most active threads instead of the most recently created ones. When more threads are active than `LIVE_STREAM_MAX_THREADS` allows, streams are ranked by a score built from the new per-thread `st` statistics (`Record<string, ThreadStat>`, where each key is a 10-minute date bucket and `ThreadStat` holds the comment count `c` and vote count `v`). Previously only the creation date counted.
  - Activity score: `Σ (c + 0.25 · v) · 0.5^(age / 30 min)` over the buckets of the last 2 hours, where `age` is measured from the end of the bucket. Recent comments dominate, votes count a quarter of a comment, and older activity fades out (half-life 30 minutes, ignored after 2 hours).
  - Freshness bonus: `3 · 0.5^(threadAge / 1 hour)` is added, so a brand new thread without any bucket yet can still compete with a moderately busy one.
  - Ties (equal scores, e.g. threads without stats) are broken by creation date, newest first, which is the previous behavior.
  - Startup: the 6-hour thread list is ranked by score and the top `LIVE_STREAM_MAX_THREADS` are streamed.
  - On-demand starts (new thread events): when the limit is reached, the stream with the lowest score is stopped, but only if the incoming thread outranks it by a margin of 2 points (to avoid flapping between similarly active threads). Previously the oldest stream was replaced by any newer thread.
  - Scheduler tick (every minute): the stats of all candidate and streamed threads are reloaded from MongoDB (`threads` collection, `tId` + `st` only), free slots are filled with the best-ranked candidates, and at most 3 running streams per tick are swapped for clearly more active threads.
  - If the statistics cannot be loaded, ranking falls back to the last known stats and then to the creation date alone.
  - Bucket keys are parsed as epoch seconds, epoch milliseconds or any `Date.parse`-compatible date string.
- `@ehog90/spect-entities` updated to `^2.3.1` (adds `Thread.st` / `ThreadStat`).

## 2026-11-1

### Added

- Live thread distribution: the set of threads that currently have a Disqus live stream is now published for other SPECT services.
  - Redis hash `LIVE_THREADS` (`threadId` → `forumId`) holds the current snapshot. It is replaced atomically on every change and expires after 5 minutes unless refreshed (refreshed on every 1-minute scheduler tick), so stale data disappears if the broker stops.
  - Kafka topic `live_threads` notifies consumers whenever the set changes, with the full snapshot plus the `added` / `removed` thread IDs. A snapshot is always sent on startup, and an empty snapshot is sent (best effort) on shutdown.
  - Store changes are debounced by 1 second, so bursts (startup, evictions, reconnect cleanup) result in a single notification.
- Consumer documentation in [docs/consumers.md](docs/consumers.md).
- JSON Schema for the `live_threads` Kafka message (`LiveThreadsMessage`):

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "LiveThreadsMessage",
  "type": "object",
  "required": ["threads", "added", "removed", "updatedAt"],
  "additionalProperties": false,
  "properties": {
    "threads": {
      "type": "array",
      "description": "Every thread that is live right now, sorted by threadId.",
      "items": {
        "type": "object",
        "required": ["threadId", "forumId"],
        "additionalProperties": false,
        "properties": {
          "threadId": { "type": "string" },
          "forumId": { "type": "string" }
        }
      }
    },
    "added": {
      "type": "array",
      "description": "Thread IDs that became live since the previous message.",
      "items": { "type": "string" }
    },
    "removed": {
      "type": "array",
      "description": "Thread IDs that stopped being live since the previous message.",
      "items": { "type": "string" }
    },
    "updatedAt": {
      "type": "string",
      "format": "date-time",
      "description": "ISO 8601 timestamp of when the snapshot was published."
    }
  }
}
```

- JSON Schema for the Redis hash `LIVE_THREADS` (`LiveThreadsRedisHash`). The field names are `threadId` and the values are `forumId`, as returned by `HGETALL LIVE_THREADS`. A missing key represents an empty set.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "LiveThreadsRedisHash",
  "description": "Value of the Redis hash LIVE_THREADS, as returned by HGETALL. Field names are threadId, values are forumId. A missing key means no live threads.",
  "type": "object",
  "propertyNames": { "type": "string", "minLength": 1 },
  "additionalProperties": { "type": "string", "minLength": 1 }
}
```
