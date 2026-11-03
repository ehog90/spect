# Live thread consumers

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
