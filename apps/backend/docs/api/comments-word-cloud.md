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
| `hungarianStem` | boolean | no      | `false` | When `true`, common Hungarian plural and case endings are removed (for example `házak` and `házakban` both become `ház`). |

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
- With `hungarianStem=true`, Hungarian inflectional endings are removed (up to two per word, longest match first). They include
  case endings (`nak`, `nek`, `ban`, `ben`, `ból`, `ből`, `ról`, `ről`, `tól`, `től`, `hoz`, `hez`, `höz`, `nál`, `nél`, `val`, `vel`, `ival`, `ivel`, `ért`, `kor`, `ig`, `ra`, `re`, `ba`, `be`, `on`, `en`, `ön`, `ot`, `et`, `öt`, `at`),
  plural and possessive endings (`ok`, `ek`, `ök`, `ak`, `ik`, `ink`, `unk`, `ünk`, `juk`, `jük`, `atok`, `etek`, `ötök`, `im`, `id`, `ja`, `je`, `ai`, `ei`, `ái`, `éi`), and `ól`/`ől`.
  At least 3 letters must remain. A plural `-ák` becomes `-a` (`katonák` → `katona`, `macskák` → `macska`), and a stem ending in `á`/`é` after a removed ending is shortened to `a`/`e` (`macskának` → `macska`).
  Accents are kept otherwise (`házak` becomes `ház`). Single-letter endings (`-k`, `-t`, `-n`, `-m`, `-d`) are not removed. The light stemmer does not merge every inflection (for example `macskák`  stays separate from `macska`).- Stop words are not removed.

## Implementation

The endpoint filters on `comment.author.userId` and `comment.time >= now (UTC) - days`, hinted on
`{ comment.author.userId: 1 }`. It does not sort, since word counts do not depend on order. It reads only
`comment.message.raw` for the user's comments in the window and counts them in one pass. It does not sort, since word counts do not depend on order.

### Errors

| Status | When |
|--------|------|
| `200 OK` with `{}` | The user has no comments in the window. |
