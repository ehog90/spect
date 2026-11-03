# Consumer guide

How other SPECT services consume data produced by the comment broker.

## Kafka topics

| Topic          | Key                    | Value                                        |
| -------------- | ---------------------- | -------------------------------------------- |
| `comments_raw` | Disqus comment ID      | `DisqusComment` (JSON)                       |
| `votes_raw`    | Vote ID                | `DisqusVote` (JSON)                          |
| `typing_raw`   | Thread ID              | `LiveTypingBody` + `forumId` (JSON)          |
| `live_threads` | `live_threads` (fixed) | [`LiveThreadsMessage`](#kafka-live_threads) (JSON) |

Brokers are configured with `KAFKA_BROKERS`. Topics must exist on the cluster (or topic auto-creation must be enabled).

## Live threads

The broker maintains Disqus live (WebSocket) streams for a limited number of threads (`LIVE_STREAM_MAX_THREADS`, default 100). The set of threads that currently have a live stream is distributed in two ways:

- **Redis** – the current state, for reading on demand.
- **Kafka** – change notifications, for reacting to updates.

For a live thread, the broker receives comments, votes and typing events in real time. For other threads of watched forums, comments are still collected by the 1-minute Disqus API polling (higher latency), but votes and typing events are not available.

### Redis: `LIVE_THREADS`

A hash on the broker's Redis instance (`REDIS_HOST`):

| Field      | Value     |
| ---------- | --------- |
| `threadId` | `forumId` |

```bash
HGETALL LIVE_THREADS            # all live threads
HKEYS LIVE_THREADS              # live thread IDs only
HEXISTS LIVE_THREADS <threadId> # is a thread live?
HGET LIVE_THREADS <threadId>    # forum of a live thread
```

- The hash is replaced atomically, so readers never see a partially written set.
- An empty set is represented by a missing key (`HGETALL` returns an empty result).
- The key has a 5-minute TTL, refreshed every minute. If the broker stops, the key expires and the set reads as empty.

### Kafka: `live_threads`

A message is published whenever the set of live threads changes (debounced by 1 second), plus:

- once on broker startup, with the full snapshot (even if empty), so consumers can reset their state;
- once on graceful shutdown (best effort), with an empty snapshot.

If publishing fails, it is retried on the next scheduler tick (every minute).

All messages use the fixed key `live_threads`, so they stay in order on a single partition. Because every message carries the full snapshot, the topic can be configured with `cleanup.policy=compact`; the latest message then always describes the current state.

```ts
interface LiveThreadsMessage {
  // Every thread that is live right now, sorted by threadId.
  threads: { threadId: string; forumId: string }[];
  // Thread IDs that became live since the previous message.
  added: string[];
  // Thread IDs that stopped being live since the previous message.
  removed: string[];
  // ISO 8601 timestamp of when the snapshot was published.
  updatedAt: string;
}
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

1. On startup, read `HGETALL LIVE_THREADS` to get the current state.
2. Subscribe to `live_threads` and replace the local state with `threads` on every message.
3. Optionally act on `added` / `removed`.

Consumers that only need an occasional check (e.g. "is this thread live?") can skip Kafka and use `HEXISTS LIVE_THREADS <threadId>`.
