# Changelog

## 2026-11-04-1

### Added

- Backfill progress over Socket.IO: the comment stream service now relays the `backfill_progress` Kafka topic to clients.
  - Connect to the Socket.IO server at path `/live`. Every client joins the `backfill_progress` room automatically.
  - On connect, the latest snapshot is sent immediately as a `backfill_progress` event, if a backfill has run since the service started.
  - Every later snapshot is broadcast to the room as a `backfill_progress` event.
  - The UI consumes it through `LiveDataService`: `backfillProgress` is a signal holding the latest `BackfillProgressMessage` or `null`. Call `startBackfillProgress()` and `stopBackfillProgress()` to join and leave the room.
  - Payload (`BackfillProgressMessage`): `backfillId`, `status` (`started`, `in_progress`, `completed`, or `failed`), `hours`, `startedAt`, `earliestTime`, `updatedAt`, `finishedAt` (set only in the terminal states), `forumsTotal`, `forumsCompleted`, `totalComments`, `forums` (each with `forumId`, `count`, and `completed`), and `error` (set only when `status` is `failed`).
  - The full schema is in the consumer guide: `docs/consumers.md#backfill-progress` in the comment stream service.
  - Malformed `backfill_progress` Kafka messages are skipped with a warning log instead of stopping the consumer.

### Changed

- The comment stream service's Kafka consumers for live threads and backfill progress now share one base class. The `live_threads` payload and socket events are unchanged.

## 2026.11-1

### Added

- Live threads over Socket.IO: the comment stream service now sends the set of threads that currently have a Disqus live stream.
  - Connect to the Socket.IO server at path `/live`. Every client joins the `live_threads` room automatically.
  - On connect, the current snapshot is sent immediately as a `live_threads` event, if the service already has one.
  - Every later change is broadcast to the room as a `live_threads` event.
  - Payload (`LiveThreadsMessage`): `threads` (every live thread, sorted by `threadId`, each with `threadId` and `forumId`), `added` and `removed` (thread IDs changed since the previous message), and `updatedAt` (ISO 8601 timestamp).
  - Example:

```json
{
  "threads": [{ "threadId": "123456789", "forumId": "spect-forum" }],
  "added": ["123456789"],
  "removed": [],
  "updatedAt": "2026-11-03T20:00:00.000Z"
}
```
