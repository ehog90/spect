# Changelog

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
