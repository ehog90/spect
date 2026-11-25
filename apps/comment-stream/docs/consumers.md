# Consumers

Data that other SPECT services and UIs need is published in Redis and Kafka. This service reads some of these topics and relays them to Socket.IO clients.

## Live threads

The set of threads that currently have a Disqus live stream is published for other SPECT services in two forms: a Redis hash and a Kafka topic. This service reads the Kafka topic and relays it to Socket.IO clients.

## Redis hash `LIVE_THREADS`

- Field name: `threadId`. Value: `forumId`.
- Read it with `HGETALL LIVE_THREADS`.
- A missing key means there are no live threads.
- The hash is replaced atomically on every change and expires after 5 minutes unless it is refreshed. It is refreshed on every 1-minute scheduler tick, so stale data disappears if the broker stops.

This service does not read or write the Redis hash. Use it when you need a point-in-time lookup from a service that already has a Redis connection.

### JSON Schema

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

## Kafka topic `live_threads`

Consumers receive a notification whenever the set of live threads changes.

- Every message carries the full snapshot, plus the `added` and `removed` thread IDs since the previous message.
- A snapshot is always published on producer startup.
- An empty snapshot is published on a best-effort basis on shutdown.
- Changes are debounced by 1 second, so bursts such as startup, evictions, or reconnect cleanup produce a single message.

### JSON Schema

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

### How this service consumes the topic

- Each process start uses a new consumer group and reads the topic from the beginning. A committed offset would skip the latest snapshot, which may be the only one the producer ever sends. The cost is that every start replays the retained topic. Keep the topic compacted or its retention short.
- On startup it records the high watermark of every partition. It holds messages back until each partition has been read up to that point, then broadcasts the most recent snapshot. This means clients never receive a stale snapshot from before the catch-up.
- After catch-up, each message is forwarded as it arrives.
- Messages that are not valid JSON are logged and skipped.

## Socket.IO distribution

The gateway is served at the Socket.IO path `/live`. Connect with the `path` option:

```ts
import { io } from 'socket.io-client';

const socket = io('http://localhost:3000', { path: '/live' });
socket.on('live_threads', (message: LiveThreadsMessage) => {
  // message has the same shape as the Kafka LiveThreadsMessage above
});
```

- Every client is joined to the `live_threads` room automatically when it connects. No `join-room` call is needed.
- If a snapshot has already been received, the client gets it immediately on connect.
- If no snapshot has been received yet, nothing is sent on connect. The client receives the first snapshot when the Kafka catch-up completes or when the set next changes.
- Each later Kafka message is broadcast to the room as a `live_threads` event with the same payload.
- Clients can still leave the room with `leave-room` and `live_threads` as the room name.

## Backfill progress

Progress of a comment backfill is published on the Kafka topic `backfill_progress`. Consumers receive a message when a backfill starts, each time a forum finishes (with its comment count), and once more when the backfill completes or fails.

- Every message carries the full snapshot: status, per-forum counts, totals, timestamps, and error. A consumer never needs to combine earlier messages.
- The `backfillId` equals the `backfillId` returned by the HTTP request that started the backfill.
- The current state is also available over HTTP with `GET /backfill/status`, which returns `{ running, progress }`. `progress` is the latest snapshot, or `null` if no backfill has run since startup.

### Status values

- `started`: the backfill was accepted, forums are not loaded yet.
- `in_progress`: forums are being fetched.
- `completed` and `failed` are terminal. `finishedAt` is set only in these states, and `error` is set only when the status is `failed`.

### JSON Schema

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

### How this service consumes the topic

It uses the same snapshot consumer as live threads: a new consumer group per process start, reading from the beginning of the topic, holding messages back until catch-up completes, and skipping malformed JSON. Keep the topic compacted or its retention short, as described for `live_threads`.

### Socket.IO

Use the `backfill_progress` event on the `/live` path:

```ts
socket.on('backfill_progress', (message: BackfillProgressMessage) => {
  // message has the same shape as the Kafka BackfillProgressMessage above
});
```

- Every client is joined to the `backfill_progress` room automatically when it connects.
- If a snapshot has already been received, the client gets it immediately on connect.
- Each later Kafka message is broadcast to the room as a `backfill_progress` event with the same payload.

## Recent active users

Kafka topic `recent_active_users` holds the users who recently commented, for every forum, in one message. The message is the whole dataset, so consumers replace their entire state with every message.

The topic uses the fixed key `recent_active_users`, and it must be configured with `cleanup.policy=compact`. A new consumer then always finds the current state as the last message. Consumers should not treat the topic as an event log.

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

### How this service produces the topic

- The service reads the `comments` topic read-only, with its own consumer group (`<KAFKA_CONSUMER_GROUP_ID>-active-users`). It does not write to `comments` and does not commit offsets for the other consumers' groups.
- Each comment moves its author's latest activity in its forum forward. Live and backfilled comments both count.
- A publish happens when a comment changes the dataset, debounced to at most one publish per second. A sweep runs every minute. It prunes users who aged out of the window and retries failed publishes.
- The first sweep after startup always publishes, even if the dataset is empty. Nothing is published until the last state has been read back from the topic, so a restart never publishes a partial state.
- Comment offsets are committed only after a successful publish.
- The window is set by `RECENT_ACTIVE_USERS_MINUTES` (default `15`). Other values fall back to the default.
- Run one instance of this service. The active-user state is held in memory.

### How this service relays the topic

It uses the same snapshot consumer as live threads. Clients receive the state through the `recent_active_users` Socket.IO event described below.

### Socket.IO

Clients must join the room to receive the state:

```ts
socket.emit('join-room', 'recent_active_users');
socket.on('recent_active_users', (message: RecentActiveUsersMessage) => {
  // replace the whole local state with message
});
```

- Joining sends the latest state to that client only, if one has been received.
- Each later Kafka message is broadcast to the `recent_active_users` room as a `recent_active_users` event with the same payload.

## Thread subscriptions

A UI that shows a single thread can subscribe to that thread's events instead of filtering the global streams.

```ts
import { io } from 'socket.io-client';

const socket = io('http://localhost:3000', { path: '/live' });

socket.emit('join-thread', threadId);
socket.on('comments', (comment: Comment) => {
  // only comments whose threadBody.threadId equals threadId
});
socket.on('regorings', (comment: Comment) => {});
socket.on('votes', (vote: Vote) => {});
socket.on('ticks', (tick: TickEvent) => {});

// When the view no longer needs the thread:
socket.emit('leave-thread', threadId);
```

- `join-thread` and `leave-thread` take the thread ID as a string. An empty or non-string value is logged and ignored.
- A socket can join several threads on the same connection. Each thread is a Socket.IO room named `thread:<threadId>`.
- Events are delivered under the same event names and with the same payloads as the global streams. The thread ID is read from `threadBody.threadId` for `comments` and `regorings`, and from `threadId` for `votes` and `ticks`.
- Only events published after the join are delivered. Joining does not replay earlier events.
- `saved_media` events carry no thread ID, so they are never sent to thread rooms. Use the global `saved_media` room instead.
- `ticks` events with a `null` `threadId` (for example `MEDIA`) are only sent to the global `ticks` room.
- Thread rooms are additive. A socket that also joins the global room for an event type receives each event once.
- Socket.IO removes the socket from all rooms when it disconnects, so there is no need to leave on disconnect.

## Outdated users backfill progress

Kafka topic `outdated_users_backfill_progress` carries progress updates from the user-worker when it refreshes outdated user data. The fixed message key `outdated_users_backfill_progress` keeps all events on one partition (ordered).

- `outdated_users_backfill_progress` gains a `counting` status, published before the outdated users count runs. Its `total` is `null` until the count finishes. See the progress message documentation below.

```ts
type OutdatedUsersBackfillProgressMessage = {
  // ISO 8601 timestamp of when the check started inside the worker
  startedAt: string;
  // 'counting'    — emitted once before the outdated users count runs; total is null, processed/updated/failed are 0
  // 'started'     — emitted once after the count, before any user is processed; total is set, processed/updated/failed are 0
  // 'in_progress' — emitted every 100 processed users
  // 'completed'   — emitted once after the last user; processed === updated + failed
  status: 'counting' | 'started' | 'in_progress' | 'completed';
  // Total number of outdated users found by the count, or null until the count finishes
  total: number | null;
  // Number of users processed so far (updated + failed)
  processed: number;
  // Number of users successfully refreshed
  updated: number;
  // Number of users whose refresh failed (skipped, retried on the next run)
  failed: number;
  // ISO 8601 timestamp of when this message was published
  updatedAt: string;
};
```

### How this service consumes the topic

It uses the same snapshot consumer as live threads and backfill progress: a new consumer group per process start, reading from the beginning of the topic, holding messages back until catch-up completes, and skipping malformed JSON.

### Socket.IO

Use the `outdated_users_backfill_progress` event on the `/live` path:

```ts
socket.on('outdated_users_backfill_progress', (message: OutdatedUsersBackfillProgressMessage) => {
  const percentage = message.total !== null && message.total > 0 ? Math.round((message.processed / message.total) * 100) : 0;
  // Display progress: processed / total users (total is null while counting)
  // Display stats: updated succeeded, failed retried
  // Display status: counting / started / in_progress / completed
});
```

- Every client is joined to the `outdated_users_backfill_progress` room automatically when it connects.
- If a snapshot has already been received, the client gets it immediately on connect.
- Each later Kafka message is broadcast to the room as an `outdated_users_backfill_progress` event with the same payload.
- Progress is emitted when counting starts, once the total is known, every 100 users processed, and once more when the run completes.

## Container metrics

Kafka topic `spect-container-metrics` (overridable via `KAFKA_METRICS_TOPIC`) carries resource metrics published by `spect-container-monitor`. One message is published per container per collection cycle (every 30 seconds by default). Each message represents the current resource usage of one container.

The message key is `{serviceName}/{replicaIndex}` (e.g. `spect-api/2`), which routes all messages for a given replica to the same partition. Consumers always see a consistent time series per replica without cross-partition merging.

```ts
type ContainerMetricsMessage = {
  // MongoDB ObjectId string
  id: string;
  // First 12 characters of the Docker container ID
  containerId: string;
  // Container name without the leading "/"
  containerName: string;
  // com.docker.compose.service label; falls back to container name for non-Compose containers
  serviceName: string;
  // com.docker.compose.container-number parsed to 1-based int; 1 when absent
  replicaIndex: number;
  // UTC ISO-8601 timestamp of when this sample was collected
  collectedAt: string;
  // Hostname of the spect-container-monitor instance that collected this sample
  collectorHost: string;

  // % of total host CPU used by this container across all cores.
  // Values above 100 are possible on multi-core hosts.
  cpuUsagePercent: number;

  // Working-set bytes (usage minus page cache)
  memoryUsageBytes: number;
  // Container memory limit in bytes; 0 means unlimited / host total
  memoryLimitBytes: number;
  // memoryUsageBytes / memoryLimitBytes × 100; 0 when memoryLimitBytes is 0
  memoryUsagePercent: number;

  // Cumulative counters since container start, summed across all interfaces.
  // Compute rate = (current - previous) / intervalSeconds.
  networkRxBytes: number;
  networkTxBytes: number;

  // Cumulative block I/O counters since container start.
  blockReadBytes: number;
  blockWriteBytes: number;
};
```

### How this service consumes the topic

The consumer reads the topic from the beginning on each process start (new consumer group per start, like all snapshot consumers in this service). On startup it records the high watermark of every partition, holds all messages back, and tracks the latest message per `serviceName/replicaIndex` key. Once every partition has been read up to its high watermark, it emits one `container_metrics` event per container to any connected clients in the room. After catch-up each incoming message is forwarded immediately.

Malformed JSON messages are logged and skipped. Keep the topic compacted (or retention short) so catch-up stays fast.

### Socket.IO

Clients must join the room to receive metrics:

```ts
import { io } from 'socket.io-client';

const socket = io('http://localhost:3000', { path: '/live' });

socket.emit('join-room', 'container_metrics');

// Build a local map of serviceName/replicaIndex → latest metrics.
// Each event carries one container's latest sample.
const metrics = new Map<string, ContainerMetricsMessage>();

socket.on('container_metrics', (message: ContainerMetricsMessage) => {
  metrics.set(`${message.serviceName}/${message.replicaIndex}`, message);
});
```

- Clients send `join-room` with `'container_metrics'` to subscribe.
- On join, the service emits one `container_metrics` event per container currently in its in-memory store. If no metrics have been received yet, nothing is sent.
- After join, each new Kafka message is broadcast to the room as a `container_metrics` event with the same payload.
- Group by `serviceName` and aggregate across `replicaIndex` values to get service-level totals.
- Network and block I/O fields are **cumulative** counters. Subtract consecutive samples to compute rates:
  ```ts
  const rxRate = (current.networkRxBytes - previous.networkRxBytes) / intervalSeconds;
  ```

