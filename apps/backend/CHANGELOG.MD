# Changelog

## 2026.11-2

### Added
- Per-thread activity statistics in 10-minute buckets, stored on the thread document itself (`threads` and `threads-ttl`, field `st`). Every incoming comment increments the bucket's comment count (`c`) at the comment's time; every cast vote (up or down, not retractions) increments the vote count (`v`) at ingestion time. Buckets are keyed by their UTC start, e.g. `2026-11-01T14:10Z`, and are written with a single atomic `$inc` upsert into the embedded map, so concurrent comments and votes never overwrite each other. MongoDB 4.4 compatible; no new collection or index.
- `GET /api/threads/{threadId}/stats?hours={n}`: returns the thread's buckets as a time-ordered list of `{ bucket, comments, votes }`. `hours` is optional and limits the result to buckets starting within the last `n` hours. Returns 404 for an unknown thread.
- Thread search keys: each thread stores `sk`, the distinct lowercase 3-character substrings of its title and slug (`threads` and `threads-ttl`, not serialized to JSON). A multikey index on `sk` (MongoDB 4.4 compatible) lets plain-text thread searches of at least 3 characters narrow candidates before the existing regex runs. Searches with regex syntax, or shorter than 3 characters, use the regex only.
- API contracts for the Threads changes (thread object, `search/stream` SSE frames, `{threadId}/stats`) are documented in [`docs/api/threads.md`](docs/api/threads.md).

### Changed
- Thread list and search endpoints (`GET /api/threads`, `/today`, `/search`, `/search/stream`) exclude the stats map via projection, so their payloads are unchanged. The raw map is never serialized to JSON; use the stats endpoint.
- `GET /api/threads/search/stream` now uses a Mongo batch size of 1, so each match is emitted as soon as it is found instead of after a full batch.
- Filtered thread lists (`GET /api/threads?search=` and `GET /api/threads/today?search=`) are sorted by `created` descending instead of `commentCount` descending. This matches the main search endpoints and lets MongoDB use the `threads` `created` index for both the time range and the sort, instead of sorting every match in memory.
- Thread search (`/api/threads/search`, `/search/stream`, and the filtered lists) adds an indexed `sk` trigram prefilter ahead of the unchanged regex, so results are the same but MongoDB examines far fewer documents. The prefilter is used only after the startup backfill of `sk` for existing threads completes in the API process; until then, searches use the regex alone.
- Forum statistics are read from and written to the `statistics` collection only.
- `statistics` collection: added a descending index on `time`, used by the forum statistics time-range query. Compatible with MongoDB 4.4.

### Notes
- Stats only start accumulating from deployment; existing threads have no history. Buckets are only written for threads that already exist in `threads` (`IsUpsert = false`), matching how `commentCount` is maintained.
- The `sk` backfill runs once at each API startup over threads missing `sk` (batches of 500, idempotent). Threads saved by a Processor still running code from before this change will lack `sk` until the next API restart; restart the API after rolling out the Processor.

## 2026.11-1

### Added
- `GET /api/threads/search/stream?searchString={text}&limit={n}`: Server-Sent Events (SSE) variant of `GET /api/threads/search`. Each matching thread is sent as a `data:` line containing the same JSON object the regular endpoint returns, ordered by `Created` descending. The stream ends with `event: done`. Contract: [`docs/api/threads.md`](docs/api/threads.md). See the UI instructions in `spect-ui/docs/thread-search-stream.md`.

### Changed
- `threads` collection: added a descending index on `Created`, used by thread search sorting. Compatible with MongoDB 4.4.
- `ThreadsController` now derives from `Controller`.
- Thread search filter logic is shared between the regular and streaming search methods.
