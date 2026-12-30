# spect-localizer

Finds the places named in the live comments: streets, settlements, countries, sights. It does continuously what the
chat's `locate_places` tool does on request (see [chat-map.md](../chat/docs/chat-map.md)).

A forum is only analysed when **Geolokálható** is switched on for it on the UI's **Megfigyelés** page
(`geolocatable` of the watched forum, off by default).

## How it works

For each message of the Kafka topic `comments` (published by `spect-comment-processor` once a comment is saved):

1. Comments of forums that are not geolocatable are skipped. The forums are loaded at the start and refreshed
   every 10 minutes, so the switch applies within 10 minutes.
2. The text is cleaned (quotes, HTML and links removed). A comment with no text left is skipped.
3. A comment that already has its places is skipped: backfills publish old comments again.
4. Claude returns the places as JSON, at once or [in a batch](#batch-processing).
5. The geocoder finds the coordinates and the address of each place.
6. The result is saved on the comment itself, in the `geo` field (in `comments-all`, and in `regorings` when the
   comment is a regoring). A comment without a place gets an empty list.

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

Without batch processing a failing comment is tried five times, then logged and skipped. Nothing is stored for it, so a later backfill analyses
it. A new consumer group starts at the end of the topic: comments from before the first start are not analysed.

## Batch processing

With `LOCALIZER_BATCH_PROCESSING=true` the comments go through Claude's
[Message Batches API](https://platform.claude.com/docs/en/build-with-claude/batch-processing): half the price, but the
places arrive later, usually within an hour and at most in a day.

1. The comments are collected and submitted as one batch on the schedule of `LOCALIZER_BATCH_CRON` (or when there are
   10 000). Their Kafka offsets are committed only after that, so a restart loses none of them.
2. Just before the submit a `max_tokens: 0` call puts the instructions into the prompt cache. The ID of the batch
   goes to the topic `localizer_batches`.
3. A second consumer (group `<KAFKA_CONSUMER_GROUP_ID>-batches`) holds the open batches; a cron job checks them every
   minute and stores the results of each one that has ended. When Claude or the geocoder is unavailable, it tries again
   the next minute. A batch is committed once it and all earlier ones are stored, so a restart loses none.

The mode can be switched at any time: both use the same consumer group, and the results of the batches submitted
earlier are still stored after it is switched off.

Batch mode is only cheaper while the requests of a batch hit the prompt cache, which Anthropic provides on a best
effort basis there: with Claude Haiku 5.5 and this prompt, the hit rate has to be above about 85%. Watch the `from
cache` and `written to cache` counts of the batches. A comment whose request failed or expired in the batch is counted in
the log and stays without `geo`. A comment published again while its batch is still running is analysed twice.

## Changing the geocoder

The geocoders are shared with `spect-mcp` ([packages/geo](../../packages/geo)) and chosen with the same variables:
`GEOCODERS` (`nominatim` by default, `photon,nominatim` tries Photon first), `NOMINATIM_URL` and `PHOTON_URL`. Compose
passes the values of `.env` to both services. The public Nominatim allows one request per second; each process keeps
to that on its own, so for large backfills use Photon first or an own Nominatim.

## Prompt cache

[`system-prompt.md`](system-prompt.md) is the same in every request and is cached for one hour; only the comment
after it is charged at the full input price. Every call logs its token counts:

```
🧮 1 comment(s), tokens: 2210 from cache, 0 written to cache, 41 uncached, 12 output
```

- After the first call, `from cache` must not be 0 while comments arrive at least hourly. In a batch the requests run
  in parallel, so the cache is best effort there: some of them write it again.
- A prompt shorter than the model's minimum is silently not cached; the service logs a warning then. The minimum is
  512 tokens for Claude Haiku 5.5, but 4096 for Claude Haiku 4.5, where this prompt is too short.
- Do not put anything that changes (time, forum, comment) into the system prompt: every change is a new cache entry.

## Running

```sh
pnpm --filter spect-localizer start:dev    # watch mode, health endpoint on http://localhost:5050
pnpm nx run spect-localizer:build          # builds the workspace packages first
pnpm --filter spect-localizer test
```

It needs Kafka, MongoDB and a Claude credential. In Compose it is `spect-localizer` (one replica, no host
port), built from `docker/nest.Dockerfile` with `APP=localizer`. `GET /health/ready` answers 200 when MongoDB and
Kafka are connected.

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `5050` | HTTP port of the health endpoint. Without it the service listens on localhost only. |
| `HOST` | – | Overrides the listening address. |
| `MONGO_HOST`, `MONGO_PORT` | `localhost`, `27017` | MongoDB. |
| `KAFKA_BOOTSTRAP_SERVERS` | see [packages/kafka](../../packages/kafka) | Kafka brokers. |
| `KAFKA_CONSUMER_GROUP_ID` | `spect-localizer` | Consumer group. |
| `GEOCODERS` | `nominatim` | Geocoders in order of precedence, comma separated: `photon`, `nominatim`. |
| `PHOTON_URL`, `NOMINATIM_URL` | the public services | Geocoder endpoints. |
| `LOCALIZER_BATCH_PROCESSING` | `false` | `true` uses the Message Batches API. |
| `LOCALIZER_BATCH_CRON` | `*/15 * * * *` | When the collected comments are submitted as a batch. Quote it in `.env`. |
| `ANTHROPIC_API_KEY` | – | Claude API key. |
| `ANTHROPIC_BASE_URL`, `ANTHROPIC_AUTH_TOKEN` | `https://api.anthropic.com` | A gateway instead (bearer token); the API key wins when both are set. |
| `LOCALIZER_MODEL` | `claude-haiku-5-5` | Model ID. |
| `LOCALIZER_EFFORT` | `low` | `low`, `medium`, `high`, `xhigh` or `max`. |
| `LOCALIZER_MAX_TOKENS` | `4000` | Output token limit per comment, thinking included. |
| `LOCALIZER_SYSTEM_PROMPT_FILE` | `system-prompt.md` of the app | The instructions. Compose mounts [`system-prompt.md`](system-prompt.md), so a restart applies an edit. |
