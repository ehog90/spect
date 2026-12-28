# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2026-12-28-1] - 2026-12-28

### Changed

- The snapshot and container metrics consumers read only new messages, on stable consumer group names (without a UUID) and without offset commits. The catch-up on startup is gone: after a restart, clients get a state from the next published message on. The recent active users computation still reads its last state back.

## [2026-11-25-1] - 2026-11-25

### Added

- Kafka consumer for the `spect-container-metrics` topic (overridable via `KAFKA_METRICS_TOPIC`): receives per-container resource metrics published by `spect-container-monitor` every 30 seconds.
- Socket.IO event `container_metrics` on the `/live` path, in the `container_metrics` room. Clients send `join-room` with `container_metrics` to subscribe. On join, all currently stored container entries are sent immediately (one event per container). Each subsequent Kafka message is broadcast to the room as it arrives.
- In-memory store in the gateway: `Map<string, ContainerMetricsMessage>` keyed by `serviceName/replicaIndex`. Joining clients receive the full current state; there is no TTL (metrics update continuously).
- `ContainerMetricsMessage` type in `src/types/live-events.types.ts`, matching the JSON payload from `spect-container-monitor`.
- `ContainerMetricsConsumerService` in `src/kafka/container-metrics-consumer.service.ts` with per-key catch-up: on startup it reads the topic from the beginning, tracks the latest message per `serviceName/replicaIndex` key across all partitions, and emits the full set once every partition has reached its high watermark.
- Documentation for the Kafka topic, the message schema, and the Socket.IO consumer in [consumers.md](docs/consumers.md).

## [2026-11-11-1] - 2026-11-11

### Added

- 30-minute TTL (time-to-live) for backfill state messages when distributing to newly connecting clients.
  - When a client connects, `backfill_progress` and `outdated_users_backfill_progress` states are only sent if they were last updated within the past 30 minutes.
  - Broadcast events to all connected clients are unaffected and always emit regardless of age.
  - Timestamps are tracked per state and validated with `isBackfillProgressValid()` and `isOutdatedUsersBackfillProgressValid()` methods.
  - This prevents stale state from being delivered when backfill operations complete and are idle for extended periods.

## [2026-11-9-1] - 2026-11-09

### Added

- Kafka consumer for the `outdated_users_backfill_progress` topic: receives progress updates from the user-worker when it refreshes outdated user data.
- Socket.IO event `outdated_users_backfill_progress` on the `/live` path, in the `outdated_users_backfill_progress` room. Clients are automatically joined when they connect, and receive the latest snapshot immediately. Events are emitted when counting starts, once the total is known, every 100 users processed, and at the end of each backfill run.
- `OutdatedUsersBackfillProgressConsumerService` and related types in `src/types/live-events.types.ts`.
- Documentation for the Socket.IO consumer in [consumers.md](docs/consumers.md).

## [2026-11-08-1] - 2026-11-08

### Added

- Kafka topic `recent_active_users`: the users who recently commented, for every forum, in one message. Each message is the whole dataset, so consumers replace their entire state with every message. The message is published when a new comment changes the dataset (debounced: at most one publish per second), and by a sweep every minute, which publishes it again when users age out of the window. After a service start, the first sweep publishes the current dataset, even if empty. Failed publishes are retried on the next sweep.
- `ActiveUsersModule` (`src/modules/active-users/`) with `RecentActiveUsersService` and `ActiveUsersStore`. The service reads the `comments` topic read-only, so live and backfilled comments are both counted.
- `RECENT_ACTIVE_USERS_MINUTES` sets the activity window in minutes (default `15`). Other values fall back to the default.
- Socket.IO event `recent_active_users` on the `/live` path, in the `recent_active_users` room. Clients send `join-room` with `recent_active_users` to receive the latest state at once, and then each update.
- Documentation for the topic, the message schema, and the Socket.IO usage in [consumers.md](docs/consumers.md).

## [2026-11-06-1] - 2026-11-06

### Added

- Thread-scoped live event subscriptions on the `/live` Socket.IO gateway.
  - Clients can send `join-thread` and `leave-thread` with a thread ID to subscribe to one thread's events.
  - Each thread is a room named `thread:<threadId>`.
  - `comments`, `regorings`, `votes`, and `ticks` events that carry a thread ID are also delivered to that thread's room. They keep the same event names and payloads.
  - Clients that are in both the global room and a thread room receive each event once.
  - `saved_media` and `ticks` events without a thread ID are not sent to thread rooms.
- Documentation for thread subscriptions in [consumers.md](docs/consumers.md).
