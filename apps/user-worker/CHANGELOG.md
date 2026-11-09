# Changelog

## 2026-11-9.2

### Removed

- The Redis lock `lock:user-manager:outdated-users` is removed from the outdated users check. Each `check_outdated_users` message now starts a run unconditionally. A stale lock left by a crashed run used to make every later message a silent no-op, so the consumer appeared to ignore the topic. `RedisCacheService.tryAcquireLock` and `releaseLock` are removed with it.

## 2026-11-9.1

### Changed

- `OutdatedUsersCheckService` now publishes a Kafka message to the `check_outdated_users` topic instead of sending a REST request to the user-worker. `USER_WORKER_URL` and the `HttpModule` dependency are removed. `KafkaModule` is now imported by `UserWorkerModule`.
- The fixed message key `check_outdated_users` keeps commands on one partition (ordered) and makes the topic compactable.

### Consumer documentation — `check_outdated_users`

Topic `check_outdated_users` is a command topic: the comment broker publishes a message at `0,6,12,18` o'clock (UTC+2 by default, `OUTDATED_USERS_CRON_TZ`). The consumer (the user-worker) should process the message by checking and refreshing users whose data has not been updated within the last `hours` hours.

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

Topic `outdated_users_backfill_progress` is a progress topic: the user-worker publishes a message at the start of each outdated-users run, every 100 users processed, and once more when the run completes. The fixed message key `outdated_users_backfill_progress` keeps all events on one partition (ordered) and makes the topic compactable—consumers interested only in the latest snapshot can use `cleanup.policy=compact`.

```ts
type OutdatedUsersBackfillProgressMessage = {
  // ISO 8601 timestamp of when the check started inside the worker.
  startedAt: string;
  // 'started'     — emitted once before any user is processed; total is set, processed/updated/failed are 0.
  // 'in_progress' — emitted every 100 processed users.
  // 'completed'   — emitted once after the last user; processed === updated + failed.
  status: 'started' | 'in_progress' | 'completed';
  // Total number of outdated users found at the start of the run.
  total: number;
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
    "status": { "type": "string", "enum": ["started", "in_progress", "completed"] },
    "total": { "type": "integer", "minimum": 0 },
    "processed": { "type": "integer", "minimum": 0 },
    "updated": { "type": "integer", "minimum": 0 },
    "failed": { "type": "integer", "minimum": 0 }
  }
}
```

Example sequence for a run that processes 250 users (240 updated, 10 failed):

```json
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
