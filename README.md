# SPECT

Monorepo of every SPECT service: the .NET backend, the NestJS services (workers, MCP server, chat), the Go media
converter, the Angular UI and the shared entity package. The layout follows [`compose.yaml`](compose.yaml): one
folder per deployable service, shared code under `packages/`.

The repo was put together from the former `spect-backend`, `spect-user-worker`, `spect-comment-broker`,
`spect-comment-stream`, `spect-ui` and `spect-entities` repos. Their full history is kept: `git log -- apps/ui`
shows the UI's commits, and `git blame` works across the move.

## Contents

- [Layout](#layout)
- [Architecture](#architecture)
- [Tooling](#tooling)
- [Getting started](#getting-started)
- [Everyday commands](#everyday-commands)
- [Docker Compose](#docker-compose)
- [Configuration and secrets](#configuration-and-secrets)
- [Deployment](#deployment)
- [CI](#ci)
- [Working in the monorepo](#working-in-the-monorepo)

## Layout

```
.
├── apps/
│   ├── backend/            .NET 11 solution (SpectBackend.sln): API, processor, reactor, container monitor
│   ├── media-converter/    Go + libvips image converter
│   ├── user-worker/        NestJS: Disqus user data and fast user search
│   ├── comment-broker/     NestJS: Disqus API and live WebSocket streams → Kafka
│   ├── comment-stream/     NestJS: Kafka → Socket.IO for the UI
│   ├── mcp/                NestJS (@nestjs/mcp): MCP server over the comment archive
│   ├── chat/               NestJS: Claude chat with the MCP tools, streamed to the UI
│   ├── ai-pipeline/        NestJS: Claude-based steps on the comments (geolocation: places, geocoded)
│   ├── mock-server/        in-memory API and live socket for UI development (not deployed)
│   └── ui/                 Angular PWA, served by Caddy
├── packages/
│   ├── entities/           @ehog90/spect-entities: shared Mongoose models and types
│   ├── common/             @ehog90/spect-common: shared logic without a database (text queries, word clouds)
│   ├── db/                 @ehog90/spect-db: shared MongoDB repositories (SpectDbModule)
│   ├── geo/                @ehog90/spect-geo: shared geocoders (SpectGeoModule)
│   └── kafka/              @ehog90/spect-kafka: shared Kafka client that reconnects (SpectKafkaModule)
├── docker/
│   ├── nest.Dockerfile     shared image of the NestJS services (build arg APP)
│   └── ui.Dockerfile       UI build + Caddy
├── scripts/deploy.sh       server deployment
├── compose.yaml            the whole stack
├── nx.json                 task runner configuration
├── pnpm-workspace.yaml     workspace packages, shared versions, allowed build scripts
├── mise.toml               toolchain versions
└── lefthook.yml            pre-commit hooks
```

| Project folder | Nx project(s) | Compose service(s) | Port(s) on the host |
| --- | --- | --- | --- |
| `apps/backend/SpectBackend.Api` | `SpectBackend.Api` | `spect-api` (×2) | 5010–5012 |
| `apps/backend/SpectBackend.Processor` | `SpectBackend.Processor` | `spect-comment-processor` (×2) | – |
| `apps/backend/SpectBackend.Reactor` | `SpectBackend.Reactor` | `spect-comment-reactor` (×2) | – |
| `apps/backend/SpectBackend.ContainerMonitor` | `SpectBackend.ContainerMonitor` | `spect-container-monitor` | – |
| `apps/backend/SpectBackend.Core` | `SpectBackend.Core` | (library) | – |
| `apps/media-converter` | `media-converter` | `spect-media-converter` (×3) | – |
| `apps/user-worker` | `spect-user-worker` | `spect-user-worker` (×2) | 6525–6527 |
| `apps/comment-broker` | `spect-comment-broker` | `spect-comment-broker` | 6700 |
| `apps/comment-stream` | `spect-comment-stream` | `spect-comment-stream` | – |
| `apps/mcp` | `spect-mcp` | `spect-mcp` (×2) | 5030–5031 (`/mcp`) |
| `apps/chat` | `spect-chat` | `spect-chat` (×2) | 5040–5041 |
| `apps/ai-pipeline` | `spect-ai-pipeline` | `spect-ai-pipeline` | – |
| `apps/ui` | `spect-ui` | `spect-ui` | 5003 |
| `apps/mock-server` | `spect-mock-server` | – | 4300 (development only) |
| `packages/entities` | `@ehog90/spect-entities` | (library) | – |
| `packages/common` | `@ehog90/spect-common` | (library) | – |
| `packages/db` | `@ehog90/spect-db` | (library) | – |
| `packages/geo` | `@ehog90/spect-geo` | (library) | – |
| `packages/kafka` | `@ehog90/spect-kafka` | (library) | – |

Infrastructure from ready images: `spect-mongo` (MongoDB 4.4, host port 27019), `spect-redis`,
`spect-redpanda` (Kafka API), `spect-redpanda-console` (5020), `spect-docker-proxy`.

Each app keeps its own README, CHANGELOG and, where it has one, CLAUDE.md with the app-specific details.

## Architecture

Who talks to whom, as wired in `compose.yaml`:

| Service | Kafka (Redpanda) | MongoDB | Redis | Calls over HTTP |
| --- | --- | --- | --- | --- |
| spect-api | ✓ | ✓ | ✓ | user-worker |
| spect-comment-processor | ✓ | ✓ | ✓ | – |
| spect-comment-reactor | ✓ | ✓ | ✓ | user-worker |
| spect-media-converter | ✓ | – | – | – |
| spect-user-worker | ✓ | ✓ | ✓ | – |
| spect-comment-broker | ✓ | ✓ | ✓ | user-worker, Disqus |
| spect-comment-stream | ✓ | – | – | – |
| spect-container-monitor | ✓ | ✓ | – | Docker socket proxy |
| spect-mcp | ✓ | ✓ | – | user-worker, comment-broker, geocoders |
| spect-chat | – | ✓ | – | spect-mcp, spect-api, Claude API |
| spect-ai-pipeline | ✓ | ✓ | ✓ (forum change signal) | geocoders, Claude API |
| spect-ui (Caddy) | – | – | – | reverse proxy to the services on `spect-ui` |

Docker networks: `spect-db` (MongoDB, Redis), `spect-broker` (Redpanda), `spect-ui` (what the UI's Caddy
proxies to), `spect-docker` (Docker socket proxy for the container monitor).

## Tooling

| Tool | What it does here |
| --- | --- |
| [mise](https://mise.jdx.dev) | Pins Node 26, pnpm 12, .NET 11, Go 1.27 and regctl (`mise.toml`). Also reads `.tool-versions`, so it can replace asdf. |
| [pnpm](https://pnpm.io) workspaces | One lockfile for every TypeScript project. The apps use `packages/entities` directly (`workspace:*`), so no GitHub Packages token is needed. |
| [Nx](https://nx.dev) | Runs tasks in dependency order, caches results and knows what a change affects, across TypeScript (package.json scripts), .NET (`@nx/dotnet`, from the `.csproj` files) and Go (`apps/media-converter/project.json`). |
| [lefthook](https://lefthook.dev) | Pre-commit: oxlint and prettier with each app's own version, gofmt for Go. Installed by `pnpm install`. |
| Docker Compose + BuildKit | The whole stack; cache mounts for the pnpm store and the Go module and build caches. |
| Dependabot | npm, NuGet, Go modules, Docker base images and GitHub Actions (`.github/dependabot.yml`). |

## Getting started

Prerequisites: [mise](https://mise.jdx.dev/getting-started.html) and Docker.

```sh
git clone git@github.com:ehog90/spect.git && cd spect
mise install          # Node, pnpm, .NET, Go
mise run setup        # pnpm install, dotnet restore, go mod download
cp .env.example .env  # then fill in the secrets you need
```

Without mise, install the versions in `mise.toml` yourself (`npm i -g pnpm@12.28.0` for pnpm).

On Windows, run everything inside WSL (Ubuntu) and install the .NET runtime's ICU dependency first, otherwise `mise run setup` fails with "Couldn't find a valid ICU package installed on the system":

```sh
sudo apt-get update && sudo apt-get install -y libicu-dev
```

The Go converter needs libvips locally (`brew install vips` on macOS, `libvips-dev` on Debian/Ubuntu); the
Docker image installs it itself.

Local MongoDB and Redpanda without the app containers: see
[apps/backend/LOCAL.readme](apps/backend/LOCAL.readme).

## Everyday commands

```sh
# Run tasks
pnpm nx affected -t lint test build       # only what changed compared to main
pnpm nx run-many -t build                 # everything
pnpm nx run spect-user-worker:build       # one project (builds packages/entities first)
pnpm nx run SpectBackend.Api:build        # .NET project
pnpm nx run media-converter:test          # Go tests
pnpm nx graph                             # dependency graph in the browser
pnpm nx show projects                     # all project names
mise run outdated-images                  # newer tags of the Docker images (compose.yaml, Dockerfiles)

# Dev servers
pnpm --filter spect-ui start              # Angular dev server with proxy.conf.json
pnpm nx run spect-ui:start:mock           # UI with apps/mock-server, no backend needed (start:mock-poll on WSL)
pnpm --filter spect-user-worker start:dev # NestJS in watch mode
dotnet run --project apps/backend/SpectBackend.Api

# Dependencies
pnpm --filter spect-comment-broker add <package>
pnpm --filter spect-ui add -D <package>
```

Root shortcuts: `pnpm build`, `pnpm lint`, `pnpm test`, `pnpm affected`, `pnpm graph`, `pnpm up`.

.NET: the Nx build targets run with `--no-restore`; after a NuGet change run
`dotnet restore apps/backend/SpectBackend.sln` (or `pnpm nx run <project>:restore`).

## Docker Compose

```sh
docker compose up -d --build                  # build and start the whole stack
docker compose build spect-user-worker        # one image
docker compose logs -f spect-api
```

Build contexts:

- .NET services: `apps/backend`, with the Dockerfile of each project (`apps/backend/<Project>/Dockerfile`).
- Media converter: `apps/media-converter`.
- NestJS services and the UI: the repo root, so the workspace packages can be copied in. `docker/nest.Dockerfile`
  copies only the app and `packages/`, builds the workspace packages first (so an app-only change keeps them
  cached), then installs and builds the app, and `pnpm deploy --prod` produces a production-only `node_modules`.
  Each install takes only its filter's dependencies, with `--trust-lockfile` (the lockfile is verified locally
  and in CI); the pnpm store is a BuildKit cache mount, not an image layer. The images run as the `node` user.
- `scripts/deploy.sh` removes the replaced (dangling) images and build cache unused for 7 days after each deploy.

The top-level `name` keeps the Compose project called `spect-backend`, as it was when the compose file lived in
the backend repo. Changing it would make Compose start a second copy of the stack next to the running one.

The .NET images use `-amd64` base image tags, so on Apple Silicon build them with
`DOCKER_DEFAULT_PLATFORM=linux/amd64`.

## Configuration and secrets

All secrets go in `.env` next to `compose.yaml` (gitignored); [.env.example](.env.example) lists them.
Docker Compose and `scripts/deploy.sh` both read it.

| Variable | Used by |
| --- | --- |
| `ANTHROPIC_API_KEY` | `spect-chat`, `spect-ai-pipeline` |
| `ANTHROPIC_BASE_URL`, `ANTHROPIC_AUTH_TOKEN` | `spect-chat` through the Bifrost gateway (see the comments in `compose.yaml`) |
| `REGOR_DISQUS_API_KEY`, `REGOR_DISQUS_API_SECRET`, `REGOR_DISQUS_ACCESS_TOKEN` | `spect-user-worker`: blocking and unblocking users on Disqus |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | deployment notifications |
| `COMPOSE_PROJECT_NAME` | Compose project name (default `spect-backend`) |

Every other service setting is in `compose.yaml` with a default, overridable from `.env`.

## Deployment

On the server, the repo is cloned once and the webhook runs:

```sh
scripts/deploy.sh          # deploy what changed
scripts/deploy.sh --force  # restart every built service
```

What it does:

1. `git pull --ff-only`. No new commit: Telegram "nothing to do", exit.
2. Telegram start message with the last commit of every changed app/package.
3. `docker compose build` of every image. Unchanged services are cache hits and keep their image ID; a change
   rebuilds exactly the images whose Dockerfile copies the changed files (a change in `packages/entities`
   rebuilds `spect-user-worker` and `spect-comment-broker`, a change in `SpectBackend.Core` every .NET service
   using it). Progress is shown per service: a live table in a terminal (current step and its last output
   line), only the changes without one (webhook), and one Telegram message that is edited in place. On failure
   the build log goes to Telegram and the running stack is left alone.
4. The services whose new image differs from the image of their running containers are stopped, then
   `docker compose up -d` starts them on the new image.
5. Telegram message with the restarted services.

The server only needs git and Docker; Node, .NET and Go are only used inside the images.

A release that needs a manual step lists it under **Migration** in the CHANGELOG of the app; for example
`spect-localizer` → `spect-ai-pipeline` in [apps/backend/CHANGELOG.MD](apps/backend/CHANGELOG.MD) (2026-12-31-1).

## CI

[.github/workflows/ci.yml](.github/workflows/ci.yml), on pull requests and pushes to main:

- `affected`: toolchain from `mise.toml`, `pnpm install --frozen-lockfile`, `dotnet restore`, then
  `nx affected -t lint test build` against the last successful main commit (`nrwl/nx-set-shas`).
- `docker`: `docker compose build` of the whole stack.

[auto-merge.yml](.github/workflows/auto-merge.yml) merges minor Dependabot updates.

## Working in the monorepo

- pnpm does not hoist: every import must be a declared dependency of its own package. A missing one fails
  with "Cannot find module" even if another app has it.
- Versions that must match across packages (Mongoose and `@nestjs/mongoose`, shared by the entity models and the
  apps) are in the `catalog` of `pnpm-workspace.yaml`; packages refer to them as `"catalog:"`.
- Dependencies allowed to run install scripts are listed under `allowBuilds` in `pnpm-workspace.yaml`. A new
  native dependency fails the install until it is approved there (`pnpm approve-builds <package>`).
- The workspace packages are injected into the apps as copies (`injectWorkspacePackages`), resolved with the
  app's own peers; after `build` they are synced into the apps automatically. Building an app through Nx builds
  the packages first.
- `packages/common` (`@ehog90/spect-common`) has no runtime dependencies: the comment text query rules
  (validation, normalisation, description), the search criteria, the word cloud with its Hungarian word lists,
  the chronology cursor and the .NET date formats. `packages/db` (`@ehog90/spect-db`) holds the MongoDB side:
  `SpectDbModule` registers the comment, regoring, thread and watched-forum models and exports the repository
  services; the app opens the connection itself with `MongooseModule.forRoot`. Its Nest and Mongoose
  dependencies are peers, so the app's copies are used.
- `packages/geo` (`@ehog90/spect-geo`) is the geolocation shared by `spect-mcp` and the geolocation step of `spect-ai-pipeline`: `SpectGeoModule`
  provides the `GEOCODER` (Nominatim and Photon, in the order of `GEOCODERS`), and `cleanCommentText` strips from a
  comment what cannot name a place. A new geocoder is added there, to `GEOCODER_FACTORIES`.
- `packages/kafka` (`@ehog90/spect-kafka`) is the Kafka client of every NestJS service. The root module imports
  `SpectKafkaModule.forRoot({ clientId })`; services create producers and consumers through `KafkaClientService`.
  Producers connect with exponential backoff and reconnect after a disconnect, and `send` waits for the
  connection (`connectTimeoutMs`, 30s by default). Consumers retry their start with backoff, are restarted after
  any crash (kafkajs itself gives up after a non-retriable one), and skip a message whose handler fails three
  times instead of blocking the partition. Requests are retried for about 40s, enough for a Redpanda restart.
  On shutdown the consumers are stopped before the producers are disconnected. Brokers come from
  `KAFKA_BROKERS` or `KAFKA_BOOTSTRAP_SERVERS`, the base consumer group from `KAFKA_CONSUMER_GROUP_ID`, and
  `KAFKA_LOG_LEVEL` (`nothing`, `error`, `warn`, `info`, `debug`; `warn` by default) sets what kafkajs logs
  through the Nest logger. Nest and kafkajs are peers.
- The workspace packages are private and keep version `1.0.0`; none is published. Their `package.json` is copied
  into the Docker images before the install, so changing it (dependencies, scripts) reruns the install. A new
  workspace package needs its `package.json` listed in [docker/nest.Dockerfile](docker/nest.Dockerfile).
