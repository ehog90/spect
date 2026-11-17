# Comments by user — word cloud

`GET /api/comments/by-user/{userId}/word-cloud` returns word counts for the comments a user wrote within a time window,
as a JSON object. Release: `2026-11-17-2`.

Related: [`comments-last-by-user-sse.md`](comments-last-by-user-sse.md). The word cloud uses the same windowed query.

---

## Request

### Route & query parameters

| Name           | Type    | Required | Default | Description |
|----------------|---------|----------|---------|-------------|
| `userId`       | string  | yes      | —       | Disqus user id of the comment author. |
| `days`         | integer | no       | `7`     | Length of the window in days, counted back from the server's current time (UTC). Clamped to `1`-`30`, as in `last-by-user-sse`. |
| `hungarianStem` | boolean | no      | `false` | When `true`, each word is reduced with the Lucene.NET Hungarian light stemmer, so inflected forms (for example `házak` and `házakban`) are counted together. |

Example: `GET /api/comments/by-user/abc123/word-cloud?days=14&hungarianStem=true`

## Response

### `200 OK`

```json
{
  "kert": 4,
  "jó": 2
}
```

- Keys are words, values are the number of occurrences across the window.
- Text is lowercased (invariant culture). Only runs of letters (`\p{L}`) are counted, so accented letters stay in the word.
- Words shorter than 3 letters are skipped. URLs and HTML entities (for example `&quot;`) are removed first.
- With `hungarianStem=true`, keys are stems, not the original words. A stem can be shorter than a dictionary word
  (for example `macska` becomes `macs`). The light stemmer does not merge every inflection (for example `macskák`
  stays separate from `macska`).
- Stop words are not removed.

## Implementation

The endpoint uses the same filter, sort and index hint as `last-by-user-sse`: `comment.author.userId` and
`comment.time >= now (UTC) - days`, hinted on `{ comment.time: -1 }`. It reads only `comment.message.raw` and streams
the results in batches of 1000, so it never holds all comments in memory.

### Errors

| Status | When |
|--------|------|
| `200 OK` with `{}` | The user has no comments in the window. |
