# Changelog

## 2.0.0

- The enabled forums are no longer reloaded every 10 minutes: they are loaded at the start, then on the API's Redis
  signal `spect:watched-forums-changed` and after a Redis reconnect. New variable `REDIS_HOST`.

- Renamed from `spect-localizer` to `spect-ai-pipeline`: a pipeline of Claude-based steps, each switched on per forum
  in `aiPipeline` of the watched forum. Geolocation (the former localizer) is the first step; adding a step is
  described in the README.
- Each step has its own prompt in `prompts/<step>.md` (the geolocation prompt was `system-prompt.md`) and may have its
  own model, effort and token limit (`AI_PIPELINE_<STEP>_*`, else `AI_PIPELINE_*`).
- New names: consumer group `spect-ai-pipeline`, batch topic `ai_pipeline_batches` with `custom_id`
  `<step>-<commentId>`, variables `AI_PIPELINE_*` instead of `LOCALIZER_*`. Nothing is taken over from the localizer:
  see "Migrating from spect-localizer" in the README.

## 1.0.0

- First release, as `spect-localizer`: reads the `comments` topic, finds the places in the comments of the forums marked as geolocatable
  with Claude Haiku (cached system prompt), geocodes them with the shared geocoders of `packages/geo` and stores both
  results in the `geo` field of the comment. `LOCALIZER_BATCH_PROCESSING` switches to Claude's Message Batches API.
