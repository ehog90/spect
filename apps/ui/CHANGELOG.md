# Changelog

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
