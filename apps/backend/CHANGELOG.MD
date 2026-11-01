# Changelog

## 2026.11-1

### Added
- `GET /api/threads/search/stream?searchString={text}&limit={n}`: Server-Sent Events (SSE) variant of `GET /api/threads/search`. Each matching thread is sent as a `data:` line containing the same JSON object the regular endpoint returns, ordered by `Created` descending. The stream ends with `event: done`. See the UI instructions in `spect-ui/docs/thread-search-stream.md`.

### Changed
- `threads` collection: added a descending index on `Created`, used by thread search sorting. Compatible with MongoDB 4.4.
- `ThreadsController` now derives from `Controller`.
- Thread search filter logic is shared between the regular and streaming search methods.
