# spect-mcp

MCP server of SPECT: read-only tools, prompts and resources over the Disqus comment archive, for `spect-chat`
and any other MCP client (for example Claude Desktop). It replaces `SpectBackend.Mcp` (.NET) with the same
tools, prompts, resources, server instructions and results.

Built on NestJS 12 and [`@nestjs/mcp`](https://docs.nestjs.com/mcp/overview): every tool, prompt and resource is a
decorated method of a provider, with a zod schema. The server is stateless Streamable HTTP at `/mcp`.

## Running

```sh
pnpm --filter spect-mcp start:dev     # watch mode, http://localhost:5030/mcp
pnpm nx run spect-mcp:build           # builds packages/entities first
pnpm --filter spect-mcp test
```

In Compose it is `spect-mcp` (two replicas, host ports 5030–5031), built from `docker/nest.Dockerfile` with
`APP=mcp`. `GET /health/ready` answers `"ready"`.

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `5030` | HTTP port. Without it the server listens on localhost only; with it on all interfaces. |
| `HOST` | – | Overrides the listening address. |
| `MONGO_HOST`, `MONGO_PORT` | `localhost`, `27017` | MongoDB (`disqus-finder-dotnet` database), read only. |
| `MONGO_MAX_POOL_SIZE`, `MONGO_MIN_POOL_SIZE`, `MONGO_MAX_CONNECTING`, `MONGO_MAX_IDLE_SECONDS` | `20`, `0`, `2`, `60` | Connection pool, the same knobs as the .NET services. |
| `USER_WORKER_URL` | `http://localhost:6525` | spect-user-worker: user search, user details, Disqus blocks. |
| `COMMENT_BROKER_URL` | `http://localhost:6700` | spect-comment-broker: comment backfill. |
| `KAFKA_BOOTSTRAP_SERVERS` | `localhost:9094` | Kafka (Redpanda) for `start_user_backfill`. |
| `MEDIA_BASE_DIR` | `/dm` | Saved images, for the thumbnails of `get_comment_images`. |
| `GEOCODERS` | `nominatim` | Geocoders in order of precedence, comma separated: `photon`, `nominatim`. |
| `PHOTON_URL`, `NOMINATIM_URL` | the public services | Geocoder endpoints. |

## Layout

Each feature is a module under `src/modules/`, with its files in purpose folders next to the module file:
`tools/`, `prompts/`, `resources/` (the MCP primitives), `services/` (HTTP and Kafka clients), `dto/` (zod output
schemas and mappers), `utils/`. The MongoDB repositories are in `@ehog90/spect-db` (`SpectDbModule`, imported by
the feature modules that query); the text query rules, word clouds and cursors are in `@ehog90/spect-common`.

```
src/
├── app.module.ts         McpModule (name, version, instructions) and the feature modules
├── config/               server instructions every client gets at initialisation
├── controllers/          GET /health/ready
├── common/               error mapping (errors/), result helpers, time windows (utils/)
└── modules/
    ├── mongo/            Mongoose connection (the models are registered by SpectDbModule)
    ├── comments/         comment, search, regoring, image and word cloud tools, recent activity
    ├── threads/          thread, forum comment and vote tools, activity prompts
    ├── forums/           forum tools, the forum prompt and spect://forums/{forumId}
    ├── users/            user tools, Disqus block, the user prompt and spect://users/{userId}
    ├── dates/            format_date (.NET date formats and culture data)
    ├── backfill/         user (Kafka) and comment (comment broker) backfills
    └── geocoding/        geocoding tools; the geocoders are in @ehog90/spect-geo
```

## Compatibility with the .NET server

The results are the same as `SpectBackend.Mcp` gave, which `spect-chat` and the UI rely on:

- Properties are camelCase; null values are written, not left out.
- A tool that returns a list has `{ "result": [...] }` as structured content and the bare list as text.
- A failed tool call returns `isError` with "An error occurred invoking '&lt;tool&gt;'." unless the error is meant
  for the client (`McpError`); prompts and resources answer JSON-RPC errors the same way.
- Comment cursors (`nextCursor`, `before`) use the same encoding, so cursors from either server work.
- `format_date` follows .NET's standard and custom date formats and culture data.

Differences: timestamps are written by JavaScript (`2026-12-09T10:00:00.000Z`, milliseconds) instead of .NET
(seven fraction digits, sometimes `+00:00`); they are the same instants. Completion (`completion/complete`) of the
resource template variables is not offered, because `@nestjs/mcp` does not support it; `search_users` and
`search_forums` find the IDs instead.
