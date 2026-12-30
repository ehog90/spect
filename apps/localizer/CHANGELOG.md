# Changelog

## 1.0.0

- First release: reads the `comments` topic, finds the places in the comments of the forums marked as geolocatable
  with Claude Haiku (cached system prompt), geocodes them with the shared geocoders of `packages/geo` and stores both
  results in the `geo` field of the comment. `LOCALIZER_BATCH_PROCESSING` switches to Claude's Message Batches API.
