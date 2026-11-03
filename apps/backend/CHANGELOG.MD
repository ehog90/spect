# Changelog

## 2026.11-2

### Added
- Per-thread activity statistics in 10-minute buckets, stored on the thread document itself (`threads` and `threads-ttl`, field `st`). Every incoming comment increments the bucket's comment count (`c`) at the comment's time; every cast vote (up or down, not retractions) increments the vote count (`v`) at ingestion time. Buckets are keyed by their UTC start, e.g. `2026-11-01T14:10Z`, and are written with a single atomic `$inc` upsert into the embedded map, so concurrent comments and votes never overwrite each other. MongoDB 4.4 compatible; no new collection or index.
- `GET /api/threads/{threadId}/stats?hours={n}`: returns the thread's buckets as a time-ordered list of `{ bucket, comments, votes }`. `hours` is optional and limits the result to buckets starting within the last `n` hours. Returns 404 for an unknown thread.
- API contracts for the Threads changes (thread object, `search/stream` SSE frames, `{threadId}/stats`) are documented in [`docs/api/threads.md`](docs/api/threads.md).

### Changed
- Thread list and search endpoints (`GET /api/threads`, `/today`, `/search`, `/search/stream`) exclude the stats map via projection, so their payloads are unchanged. The raw map is never serialized to JSON; use the stats endpoint.
- `GET /api/threads/search/stream` now uses a Mongo batch size of 1, so each match is emitted as soon as it is found instead of after a full batch.
- Forum statistics are read from and written to the `statistics` collection only. The `statistics-ttl` collection is no longer used.
- `statistics` collection: added a descending index on `time`, used by the forum statistics time-range query. Compatible with MongoDB 4.4.

### Notes
- Stats only start accumulating from deployment; existing threads have no history. Buckets are only written for threads that already exist in `threads` (`IsUpsert = false`), matching how `commentCount` is maintained.

## 2026.11-1

### Added
- `GET /api/threads/search/stream?searchString={text}&limit={n}`: Server-Sent Events (SSE) variant of `GET /api/threads/search`. Each matching thread is sent as a `data:` line containing the same JSON object the regular endpoint returns, ordered by `Created` descending. The stream ends with `event: done`. Contract: [`docs/api/threads.md`](docs/api/threads.md). See the UI instructions in `spect-ui/docs/thread-search-stream.md`.

### Changed
- `threads` collection: added a descending index on `Created`, used by thread search sorting. Compatible with MongoDB 4.4.
- `ThreadsController` now derives from `Controller`.
- Thread search filter logic is shared between the regular and streaming search methods.
