# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2026-11-06-1] - 2026-11-06

### Added

- Thread-scoped live event subscriptions on the `/live` Socket.IO gateway.
  - Clients can send `join-thread` and `leave-thread` with a thread ID to subscribe to one thread's events.
  - Each thread is a room named `thread:<threadId>`.
  - `comments`, `regorings`, `votes`, and `ticks` events that carry a thread ID are also delivered to that thread's room. They keep the same event names and payloads.
  - Clients that are in both the global room and a thread room receive each event once.
  - `saved_media` and `ticks` events without a thread ID are not sent to thread rooms.
- Documentation for thread subscriptions in [consumers.md](docs/consumers.md).
