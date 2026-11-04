# Changelog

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
