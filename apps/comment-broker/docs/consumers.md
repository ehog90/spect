# Consumer guide

How other SPECT services consume data produced by the comment broker.

## Kafka topics

| Topic          | Key                    | Value                                        |
| -------------- | ---------------------- | -------------------------------------------- |
| `comments_raw` | Disqus comment ID      | `DisqusComment` (JSON)                       |
| `votes_raw`    | Vote ID                | `DisqusVote` (JSON)                          |
| `typing_raw`   | Thread ID              | `LiveTypingBody` + `forumId` (JSON)          |
| `live_threads` | `live_threads` (fixed) | [`LiveThreadsMessage`](#kafka-live_threads) (JSON) |
| `backfill_progress` | `backfill_progress` (fixed) | [`BackfillProgressMessage`](#backfill-progress) (JSON) |
| `recent_active_users` | `recent_active_users` (fixed) | [`RecentActiveUsersMessage`](#recent-active-users) (JSON) |
| `check_outdated_users` | `check_outdated_users` (fixed) | [`CheckOutdatedUsersMessage`](#check-outdated-users) (JSON) |

Brokers are configured with `KAFKA_BROKERS`. Topics must exist on the cluster (or topic auto-creation must be enabled).

## Live threads

The broker maintains Disqus live (WebSocket) streams for a limited number of threads (`LIVE_STREAM_MAX_THREADS`, default 100). The set of threads that currently have a live stream is distributed via Kafka only (topic `live_threads`); the broker's Redis is internal and must not be read by other services.

For a live thread, the broker receives comments, votes and typing events in real time. For other threads of watched forums, comments are still collected by the 1-minute Disqus API polling (higher latency), but votes and typing events are not available.

### Kafka: `live_threads`

A message is published whenever the set of live threads changes (debounced by 1 second), plus:

- once on broker startup, with the full snapshot (even if empty), so consumers can reset their state;
- once on graceful shutdown (best effort), with an empty snapshot.

If publishing fails, it is retried on the next scheduler tick (every minute). Unchanged sets are not re-published.

All messages use the fixed key `live_threads`, so they stay in order on a single partition. Because every message carries the full snapshot, the topic should be configured with `cleanup.policy=compact`; the latest message then always describes the current state, which is how a newly started consumer obtains it.

```ts
type LiveThreadsMessage = {
  // Every thread that is live right now, sorted by threadId.
  threads: { threadId: string; forumId: string }[];
  // Thread IDs that became live since the previous message.
  added: string[];
  // Thread IDs that stopped being live since the previous message.
  removed: string[];
  // ISO 8601 timestamp of when the snapshot was published.
  updatedAt: string;
};
```

Example:

```json
{
  "threads": [
    { "threadId": "10293847", "forumId": "example-forum" },
    { "threadId": "10293912", "forumId": "example-forum" }
  ],
  "added": ["10293912"],
  "removed": ["10291111"],
  "updatedAt": "2026-11-03T18:52:57.086Z"
}
```

On the first message after a broker (re)start, `added` contains every live thread and `removed` is empty. Consumers that keep their own state should therefore treat `threads` as authoritative and replace their state with it, using `added` / `removed` only as hints for side effects (e.g. subscribing / unsubscribing UI clients).

### Recommended consumer pattern

1. Subscribe to `live_threads`. With a compacted topic, a new consumer group reading from the beginning receives the latest snapshot first.
2. Replace the local state with `threads` on every message.
3. Optionally act on `added` / `removed`.

Because the broker only publishes on changes, a consumer that starts when the broker is already running relies on the compacted last message. Note that a broker restart publishes a fresh snapshot, and a graceful shutdown publishes an empty one.

## Recent active users

The broker tracks the users who recently commented in each forum. Every new comment with an author `userId` and a time inside the window (15 minutes by default, `RECENT_ACTIVE_USERS_MINUTES`) updates the activity of that user. The whole dataset, all forums together, is published as one message to the Kafka topic `recent_active_users` whenever it changes. Consumers only need Kafka; the broker's Redis is internal.

Details of the message, the publish rules and the consumer pattern are in the changelog entry [2026-11-8.1](../CHANGELOG.md#2026-11-81) (`RecentActiveUsersMessage`).

## Backfill progress

A backfill re-fetches the comments of all watched forums for the last N hours (`GET /backfill/backfill?hours=N`). It runs in the background, so the HTTP request returns immediately and the progress is reported on the Kafka topic `backfill_progress`.

### HTTP API

| Request                          | Response                                                                                                        |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `GET /backfill/backfill?hours=N` | `202 Accepted` `{ backfillId, startTime, earliestTime }`. `409 Conflict` if a backfill is already in progress. `400` if `hours` is not a positive number. |
| `GET /backfill/status`           | `200` `{ running: boolean, progress: BackfillProgressMessage \| null }` – latest snapshot since broker startup. |

- Only one backfill runs at a time; a new one can be started after the previous one reached `completed` or `failed`.
- `hours` is clamped to the comment cache window (7 days by default); the effective value is in `hours` of the message.
- The `backfillId` of the HTTP response matches the one in the Kafka messages.

### Kafka: `backfill_progress`

All messages use the fixed key `backfill_progress` (one partition, ordered). Every message is a full snapshot of the run, so a consumer can always rely on the latest message; the topic may use `cleanup.policy=compact`. Messages:

1. `started` – the backfill was accepted (no forums loaded yet).
2. `in_progress` – the forum list is loaded (all counts 0), then one message each time a forum has finished (its `count` is set and `completed` is `true`).
3. `completed` or `failed` – terminal message, `finishedAt` is set (`error` too on failure).

Progress messages are not persisted by the broker: after a broker restart `GET /backfill/status` reports no progress. A run interrupted by a restart gets no terminal message, so consumers should treat a message with a new `backfillId` as the start of a new run. Publishing problems never abort a backfill.

```ts
type BackfillProgressMessage = {
  // Unique ID of the run (same as returned by the HTTP request).
  backfillId: string;
  status: 'started' | 'in_progress' | 'completed' | 'failed';
  // Effective lookback in hours.
  hours: number;
  // ISO 8601 timestamps.
  startedAt: string;
  // Comments older than this are not backfilled.
  earliestTime: string;
  // When this message was produced.
  updatedAt: string;
  // Set when status is `completed` or `failed`, otherwise null.
  finishedAt: string | null;
  forumsTotal: number;
  forumsCompleted: number;
  // Sum of `count` of the completed forums.
  totalComments: number;
  forums: {
    forumId: string;
    // Comments obtained for the forum; 0 until `completed` is true.
    count: number;
    completed: boolean;
  }[];
  // Error message when status is `failed`, otherwise null.
  error: string | null;
};
```

The JSON Schema is in [CHANGELOG.md](../CHANGELOG.md) (version 2026-11-4.1).

Example (one forum finished, one pending):

```json
{
  "backfillId": "0b9a7a3e-5c0e-4a3a-9a53-0c1a2f6d8f11",
  "status": "in_progress",
  "hours": 24,
  "startedAt": "2026-11-04T11:09:21.140Z",
  "earliestTime": "2026-11-03T11:09:21.140Z",
  "updatedAt": "2026-11-04T11:09:35.902Z",
  "finishedAt": null,
  "forumsTotal": 2,
  "forumsCompleted": 1,
  "totalComments": 128,
  "forums": [
    { "forumId": "example-forum", "count": 128, "completed": true },
    { "forumId": "other-forum", "count": 0, "completed": false }
  ],
  "error": null
}
```

### Recommended consumer pattern

1. Subscribe to `backfill_progress` (a fresh consumer group with `fromBeginning: false`, or read the latest message of a compacted topic).
2. Group messages by `backfillId` and replace the stored state with each message.
3. Show progress as `forumsCompleted / forumsTotal`; the run is over when `status` is `completed` or `failed`.
4. Use `GET /backfill/status` to check on demand whether a backfill is running before offering to start one.

## Check outdated users

The broker publishes a command to the `check_outdated_users` topic at `11:30` and `23:30` o'clock (cron from `OUTDATED_USERS_CRON`, default `30 11,23 * * *`; timezone `OUTDATED_USERS_CRON_TZ`, default `Europe/Budapest`). The consumer is the user-worker: it refreshes every user whose data has not been updated within the last `hours` hours.

Details, the process-timeout guidance, and the consumer pattern are in the changelog entry [2026-11-9.1](../CHANGELOG.md#2026-11-91) (`CheckOutdatedUsersMessage`).
