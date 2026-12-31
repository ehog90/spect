# spect-ai-pipeline

Runs Claude-based steps on the live comments. Each step is a small Claude call per comment with its own cached
prompt, and stores its result on the comment. The steps are switched on per forum on the UI's **Megfigyelés** page
(`aiPipeline` of the watched forum, every step off by default).

| Step | Prompt | Stores | What it does |
| --- | --- | --- | --- |
| `geolocation` | [`prompts/geolocation.md`](prompts/geolocation.md) | `geo` | [The places named in the comment, geocoded](#geolocation) |

Coming from `spect-localizer`? See [Migrating from spect-localizer](#migrating-from-spect-localizer).

## How it works

For each message of the Kafka topic `comments` (published by `spect-comment-processor` once a comment is saved):

1. The steps switched on for the comment's forum are picked. A comment of a forum with no step on is skipped. The
   forums are loaded from MongoDB at the start and then only when they change: see [Forum changes](#forum-changes).
2. The text is cleaned (quotes, HTML and links removed). A comment with no text left is skipped.
3. A step that already stored its result on the comment is left out (`isPending`): backfills publish old comments
   again.
4. Claude answers each remaining step, at once or [in a batch](#batch-processing).
5. The step reads the answer and stores its result on the comment.

Without batch processing the steps of a comment run one after the other. When one fails, the comment is tried again
(five times, then logged and skipped); the steps stored already are left out then. A new consumer group starts at the
end of the topic: comments from before the first start are not analysed.

## Forum changes

The API publishes the forum's ID on the Redis channel `spect:watched-forums-changed` whenever a watched forum is
created, edited, deleted, activated, deactivated or has a step switched on or off. The message is only a signal: on it
the service loads every forum from MongoDB again, so a switch on the **Megfigyelés** page applies at once. There is no
periodic refresh.

- Signals that arrive during a reload are merged into one more reload after it.
- A failed reload keeps the previous list and is tried again after 30 seconds.
- Pub/sub is fire and forget, so the forums are also reloaded after every Redis reconnect.
- The service starts without Redis too (the forums come from MongoDB); then changes apply after a restart, and the log
  says so.
- A change made directly in MongoDB (for example the migration below) sends no signal: restart the service after it.

## Adding a step

1. Put its name into `AI_PIPELINE_STEPS` of [packages/entities](../../packages/entities/src/mongo/watched-forum.schema.ts),
   with a flag in `AiPipelineFlags`. Names are lowercase letters only: the batch `custom_id` is `<step>-<commentId>`.
2. Write `prompts/<step>.md`. Keep it the same in every request (no time, forum or comment), so it stays cached.
3. Add `src/modules/steps/<step>/` with a module and a service implementing
   [`PipelineStep`](src/modules/pipeline/types/pipeline-step.ts): `isPending`, `parse`, `empty` and `store`. See
   [`GeolocationStep`](src/modules/steps/geolocation/services/geolocation-step.service.ts).
4. Import the module in [`pipeline.module.ts`](src/modules/pipeline/pipeline.module.ts) and add the service to the
   `PIPELINE_STEPS` list. The list order is the order the steps run on a comment.
5. Backend: add the name to `AiPipelineFlags.Steps` and a property to `AiPipelineFlags` (`WatchedForum.cs`). UI: add it to
   `AiPipelineStep` (`forum.type.ts`) and to `AI_PIPELINE_STEPS` of the watch settings, which draws its switch.

The model, effort and token limit of the new step default to the `AI_PIPELINE_*` values; set
`AI_PIPELINE_<STEP>_MODEL` and the others to override them.

## Geolocation

Finds the places named in a comment: streets, settlements, countries, sights. It does continuously what the chat's
`locate_places` tool does on request (see [chat-map.md](../chat/docs/chat-map.md)). Claude returns the places as JSON,
the geocoder finds the coordinates and the address of each one, and both are saved in the `geo` field of the comment
(in `comments-all`, and in `regorings` when the comment is a regoring). A comment without a place gets an empty list,
so it is not analysed again.

```jsonc
"geo": {
  "at": ISODate("2026-12-30T16:00:00Z"),
  "model": "claude-haiku-5-5",
  "places": [{
    // what Claude found in the text
    "label": "Bécs", "query": "Wien", "countryCode": "at", "zoom": 10, "approximate": false,
    // what the geocoder answered; null when it did not find the place
    "geocoded": { "lat": 48.2084, "lon": 16.3725, "address": "Wien, Österreich", "type": "city" }
  }]
}
```

When the geocoder is unavailable nothing is stored, so the comment is tried again.

### Changing the geocoder

The geocoders are shared with `spect-mcp` ([packages/geo](../../packages/geo)) and chosen with the same variables:
`GEOCODERS` (`nominatim` by default, `photon,nominatim` tries Photon first), `NOMINATIM_URL` and `PHOTON_URL`. Compose
passes the values of `.env` to both services. The public Nominatim allows one request per second; each process keeps
to that on its own, so for large backfills use Photon first or an own Nominatim.

## Batch processing

With `AI_PIPELINE_BATCH_PROCESSING=true` the comments go through Claude's
[Message Batches API](https://platform.claude.com/docs/en/build-with-claude/batch-processing): half the price, but the
results arrive later, usually within an hour and at most in a day.

1. The comments are collected, one request per comment and step, and submitted as one batch on the schedule of
   `AI_PIPELINE_BATCH_CRON` (or when there are 10 000 requests). Their Kafka offsets are committed only after that, so
   a restart loses none of them.
2. Just before the submit a `max_tokens: 0` call per step puts its instructions into the prompt cache. The ID of the
   batch goes to the topic `ai_pipeline_batches`.
3. A second consumer (group `<KAFKA_CONSUMER_GROUP_ID>-batches`) holds the open batches; a cron job checks them every
   minute and has each step store its results of each batch that has ended. When Claude or a step's storage (the
   geocoder) is unavailable, it tries again the next minute. A batch is committed once it and all earlier ones are
   stored, so a restart loses none.

The mode can be switched at any time: both use the same consumer group, and the results of the batches submitted
earlier are still stored after it is switched off.

Batch mode is only cheaper while the requests of a batch hit the prompt cache, which Anthropic provides on a best
effort basis there: with Claude Haiku 5.5 and the geolocation prompt, the hit rate has to be above about 85%. Watch the
`from cache` and `written to cache` counts of the batches. A request that failed or expired in the batch, or whose step
is no longer in this version, is counted in the log and stores nothing. A comment published again while its batch is
still running is analysed twice.

## Prompt cache

Each step's prompt is the same in every request and is cached for one hour; only the comment after it is charged at
the full input price. Every call logs its token counts per step:

```
🧮 geolocation: 1 comment(s), tokens: 2210 from cache, 0 written to cache, 41 uncached, 12 output
```

- After the first call, `from cache` must not be 0 while comments arrive at least hourly. In a batch the requests run
  in parallel, so the cache is best effort there: some of them write it again.
- A prompt shorter than the model's minimum is silently not cached; the service logs a warning then. The minimum is
  512 tokens for Claude Haiku 5.5, but 4096 for Claude Haiku 4.5, where the geolocation prompt is too short.
- Do not put anything that changes (time, forum, comment) into a prompt: every change is a new cache entry.

## Running

```sh
pnpm --filter spect-ai-pipeline start:dev    # watch mode, health endpoint on http://localhost:5050
pnpm nx run spect-ai-pipeline:build          # builds the workspace packages first
pnpm --filter spect-ai-pipeline test
```

It needs Kafka, MongoDB, Redis and a Claude credential. In Compose it is `spect-ai-pipeline` (one replica, no host port),
built from `docker/nest.Dockerfile` with `APP=ai-pipeline`. `GET /health/ready` answers 200 when MongoDB and Kafka are
connected.

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `5050` | HTTP port of the health endpoint. Without it the service listens on localhost only. |
| `HOST` | – | Overrides the listening address. |
| `MONGO_HOST`, `MONGO_PORT` | `localhost`, `27017` | MongoDB. |
| `KAFKA_BOOTSTRAP_SERVERS` | see [packages/kafka](../../packages/kafka) | Kafka brokers. |
| `KAFKA_CONSUMER_GROUP_ID` | `spect-ai-pipeline` | Consumer group (Compose: `AI_PIPELINE_GROUP_ID`). |
| `REDIS_HOST` | `localhost` | Redis of the forum change signal. |
| `GEOCODERS` | `nominatim` | Geocoders of the geolocation step in order of precedence, comma separated: `photon`, `nominatim`. |
| `PHOTON_URL`, `NOMINATIM_URL` | the public services | Geocoder endpoints. |
| `AI_PIPELINE_BATCH_PROCESSING` | `false` | `true` uses the Message Batches API for every step. |
| `AI_PIPELINE_BATCH_CRON` | `*/15 * * * *` | When the collected comments are submitted as a batch. Quote it in `.env`. |
| `ANTHROPIC_API_KEY` | – | Claude API key. |
| `ANTHROPIC_BASE_URL`, `ANTHROPIC_AUTH_TOKEN` | `https://api.anthropic.com` | A gateway instead (bearer token); the API key wins when both are set. |
| `AI_PIPELINE_MODEL` | `claude-haiku-5-5` | Model ID of every step. |
| `AI_PIPELINE_EFFORT` | `low` | `low`, `medium`, `high`, `xhigh` or `max`. |
| `AI_PIPELINE_MAX_TOKENS` | `4000` | Output token limit per comment and step, thinking included. |
| `AI_PIPELINE_<STEP>_MODEL`, `…_EFFORT`, `…_MAX_TOKENS` | the values above | One step's own settings, for example `AI_PIPELINE_GEOLOCATION_MODEL`. |
| `AI_PIPELINE_PROMPTS_DIR` | `prompts` of the app | The folder of the step prompts (`<step>.md`). Compose mounts [`prompts`](prompts), so a restart applies an edit. |

## Migrating from spect-localizer

The service, its consumer group, its batch topic and its variables were renamed, and the forum flag `geolocatable`
became `aiPipeline.geolocation`:

| Before | Now |
| --- | --- |
| `apps/localizer`, service `spect-localizer` | `apps/ai-pipeline`, service `spect-ai-pipeline` |
| consumer group `spect-localizer` (`LOCALIZER_GROUP_ID`) | `spect-ai-pipeline` (`AI_PIPELINE_GROUP_ID`) |
| topic `localizer_batches` | `ai_pipeline_batches` |
| `LOCALIZER_MODEL`, `_EFFORT`, `_MAX_TOKENS`, `_BATCH_PROCESSING`, `_BATCH_CRON` | `AI_PIPELINE_…` with the same suffix |
| `LOCALIZER_SYSTEM_PROMPT_FILE`, `system-prompt.md` | `AI_PIPELINE_PROMPTS_DIR`, `prompts/geolocation.md` |
| `WatchedForum.geolocatable` | `WatchedForum.aiPipeline.geolocation` |
| `PUT`/`DELETE /api/watched-forums/{id}/geolocation` | `PUT`/`DELETE /api/watched-forums/{id}/ai-pipeline/geolocation` |

Nothing is taken over automatically. Rename the `LOCALIZER_*` variables of `.env`, then follow the **Migration**
section of [the backend CHANGELOG](../backend/CHANGELOG.MD) (2026-12-31-1). It has the order of the steps and the
`mongo` command that moves the forum flags.
