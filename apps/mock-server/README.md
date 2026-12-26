# SPECT mock server

An in-memory stand-in for the APIs and the live Socket.IO stream the UI uses, so the UI can be developed without
MongoDB, Kafka or a running backend. It is only a development tool: it is not part of `compose.yaml` or any image.

```sh
pnpm nx run spect-ui:start:mock        # mock server + Angular dev server
pnpm nx run spect-ui:start:mock-poll   # the same, polling for file changes (WSL with the repo on a Windows drive)
pnpm nx run spect-mock-server:start    # the mock server alone
```

| Variable | Default | Meaning |
| --- | --- | --- |
| `MOCK_PORT` | `4300` | Port of the mock server. `apps/ui/proxy.mock.conf.json` points to 4300. |
| `MOCK_TICK_MS` | `15000` | Milliseconds between simulated live comments, votes and typing; `0` turns them off. |

## What is mocked

- Essential data, watched forums, thread lists and search (also the SSE stream), one thread, its stats, user
  activity, chronology and TXT export.
- Latest mentions (`last-regorings`), comments by ID, user data (badges, search) and avatars.
- The Socket.IO stream on `/api/socket`: `live_threads`, and `ticks`, `comments`, `votes` and `regorings` of the
  first thread (rooms and `join-thread` as in comment-stream).

Anything else answers `404` and is logged once as `Not mocked`. The data is generated at start from a fixed seed,
with times relative to now.

The response shapes are typed with the UI's own types (`apps/ui/src/app/types`), so `nx build` of this project
(a type check, there is nothing to compile) fails when the UI's contract changes. Node runs the TypeScript sources
directly.
