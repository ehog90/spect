# Comments by user — sliding-window word cloud

`GET /api/comments/by-user/{userId}/word-cloud/sliding` returns the word cloud of a user's last `days` days and, in the
same response, one diff for every day the window can slide back in time (up to 365 days into the past). The client
shows the first cloud and, while the user drags a slider back, applies the diffs, so no further request is needed.

Related: [`comments-word-cloud.md`](comments-word-cloud.md) (plain trailing window, same word counting and stemming).

## Request

| Parameter       | In    | Default        | Description |
|-----------------|-------|----------------|-------------|
| `userId`        | path  | —              | Disqus user ID. |
| `days`          | query | `5`            | Window length in days, 1–365. |
| `maxOffsetDays` | query | `365 − days`   | How far back the window may slide, 0 to `365 − days`. Ask for less to read less from the database. |
| `hungarianStem` | query | `false`        | Merge inflected Hungarian word forms. |

Days are whole UTC days and today counts as the newest day. A value outside the ranges returns `400`.

Example: `GET /api/comments/by-user/abc123/word-cloud/sliding?days=5&maxOffsetDays=30&hungarianStem=true`

## Response

```json
{
  "windowEnd": "2026-11-28T00:00:00Z",
  "days": 5,
  "words": { "kutya": 12, "macska": 7 },
  "steps": [
    { "offsetDays": 1, "delta": { "kutya": -2, "madár": 1 } },
    { "offsetDays": 2, "delta": { "macska": -1 } }
  ]
}
```

- `words` is the cloud at offset 0: the last `days` days, ending at `windowEnd` (exclusive, the start of tomorrow).
- Step `offsetDays: k` turns the window at offset `k − 1` into the one at offset `k`. The window moves one day back:
  the newest day leaves it and the day just before its oldest day enters it. `delta` is the signed change per word
  (entering day minus leaving day); unchanged words are left out.
- There are `maxOffsetDays` steps.

To show offset `k`: start from `words`, add the `delta` of steps `1..k` and drop words that reach 0 or less. Sliding
forward again means subtracting the same deltas.

## Cost

One database query reads the comments of `days + maxOffsetDays` days of the user (only time and text), counts the
words per day in one pass and derives every diff from the per-day counts. With the maximum range this reads a year of
the user's comments, so ask for a smaller `maxOffsetDays` when the UI does not need the whole year.

## MCP

The MCP tool `get_word_cloud_window(userId, days, offsetDays, hungarianStem, top)` returns the top words of the window
that ended `offsetDays` days ago. The chat does not give this tool to Claude; it returns a `SlidingWordCloudBlock`
(see [`chat.md`](chat.md)) and the UI loads the endpoint above itself.
