# Threads — Search Stream & Activity Stats

Two additions to the Threads API:

- **`GET /api/threads/search/stream`** — Server-Sent Events variant of thread search; results are
  pushed one by one as MongoDB finds them instead of arriving in a single JSON array.
- **`GET /api/threads/{threadId}/stats`** — per-thread activity (comments / votes) in
  **10-minute buckets**, accumulated by the processor as comments and votes arrive.

Both reuse the existing **Thread object** described below. The stats map is stored on the thread
document itself (field `st`) but is **never serialized** in thread responses — it is only exposed,
flattened, via the stats endpoint.

Related: `GET /api/threads/search` (non-streaming search), `GET /api/threads` and
`GET /api/threads/today` (thread lists), `GET /api/threads/chronology/{threadId}` (paged comment tree, see
[`chronology.md`](chronology.md)).

---

## Thread object

Returned by `search`, `search/stream`, the list endpoints, and as `thread` inside the chronology
response. Property names are camelCase (System.Text.Json web defaults).

```json
{
  "threadId": "9988776655",
  "cleanTitle": "Example article title",
  "title": "Example article title | Example Site",
  "signedLink": "https://disq.us/url?url=...",
  "message": "",
  "link": "https://example.com/article",
  "created": "2026-11-01T12:34:56Z",
  "slug": "example_article_title",
  "forumId": "exampleforum",
  "lastPush": "2026-11-01T14:12:04Z",
  "commentCount": 42,
  "streamingTimeWindows": [
    { "from": "2026-11-01T12:40:11Z", "to": "2026-11-01T13:55:02Z" }
  ]
}
```

| Field          | Type           | Description                                                        |
|----------------|----------------|--------------------------------------------------------------------|
| `threadId`     | string         | Disqus thread id.                                                  |
| `cleanTitle`   | string         | Title with site suffix stripped; one of the two fields searched.   |
| `title`        | string         | Raw Disqus title.                                                  |
| `signedLink`   | string         | Disqus signed redirect URL.                                        |
| `message`      | string         | Thread message / description (often empty).                        |
| `link`         | string         | Canonical article URL.                                             |
| `created`      | datetime (UTC) | Thread creation time. Search results are ordered by this, descending. |
| `slug`         | string         | Disqus slug; the other searched field.                             |
| `forumId`      | string         | Forum the thread belongs to.                                       |
| `lastPush`     | datetime (UTC) | Time of the most recent comment processed for this thread.         |
| `commentCount` | int            | Running total of comments processed for this thread.               |
| `streamingTimeWindows` | array, optional | When comment-broker streamed the thread live, as `{ "from", "to" }` (datetime, UTC), oldest first. Omitted if it was never streamed. While a stream is open, its `to` advances about once a minute. |

> The `stats` buckets (`st` in Mongo) are intentionally **not** part of this object. List/search
> queries exclude the field at the database level and it is marked `JsonIgnore`, so existing
> consumers see no payload change.

---

## `GET /api/threads/search/stream`

Streams threads whose `cleanTitle` **or** `slug` contains `searchString` (case-insensitive,
unanchored), newest `created` first, as **Server-Sent Events**.

```
GET /api/threads/search/stream?searchString={text}&limit={n}
Accept: text/event-stream
```

### Query parameters

| Name           | Type   | Required | Default | Description                                                   |
|----------------|--------|----------|---------|---------------------------------------------------------------|
| `searchString` | string | yes¹     | —       | Substring matched against `cleanTitle` and `slug`. Not regex-escaped — treat it as a raw pattern. |
| `limit`        | int    | no       | `100`   | Maximum number of threads emitted.                            |

¹ An empty/missing `searchString` does not error: the stream opens and immediately ends with the
`done` event and no `data` items.

### Response `200 OK` — `text/event-stream`

Headers: `Content-Type: text/event-stream`, `Cache-Control: no-cache`, `X-Accel-Buffering: no`.
Response compression is disabled for this MIME type.

The body is a sequence of SSE frames:

```
data: {"threadId":"9988776655","cleanTitle":"Example article title", ... ,"commentCount":42}

data: {"threadId":"9988776600","cleanTitle":"Another example", ... ,"commentCount":7}

event: done
data: {}

```

| Frame                       | Count   | Payload                                                         |
|-----------------------------|---------|-----------------------------------------------------------------|
| unnamed `message` (`data:`) | 0…limit | One **Thread object** (see above) per frame, same JSON as `/search`. Emitted in `created` descending order, each as soon as MongoDB returns it (batch size 1). |
| `event: done`               | exactly 1 | `{}`. Signals the result set is complete; the server then closes the connection. |

There is no `id:` field and no `retry:` hint. Errors after the stream has started cannot change
the HTTP status; the connection simply closes without a `done` frame.

### Client contract

`EventSource` **auto-reconnects** whenever the server closes the stream, which would re-run the
search in a loop. Clients **must** listen for `done` and close the source themselves:

```ts
const es = new EventSource(`/api/threads/search/stream?searchString=${encodeURIComponent(q)}&limit=50`);
es.onmessage = e => items.push(JSON.parse(e.data) as Thread);   // one thread per frame
es.addEventListener('done', () => es.close());                   // required — see above
es.onerror = () => es.close();
```

Unsubscribing early (`es.close()`) cancels the server-side cursor via the request's
cancellation token.

### Example

```bash
curl -N "https://<host>/api/threads/search/stream?searchString=budapest&limit=20"
```

---

## `GET /api/threads/{threadId}`

One [Thread object](#thread-object). `404 Not Found` (empty body) when the thread is not in `threads`.

---

## `GET /api/threads/{threadId}/user-activity`

What each user did in a thread, most active (comments + votes cast) first. Users who commented or voted are listed.
`?bucketMinutes=1|2|5|10` (default `10`) sets the width of the buckets; anything else is `400`.

```json
{
  "users": [
    {
      "userId": "123",
      "displayName": "Example User",
      "userName": "example_user",
      "replies": 1,
      "receivedReplies": 2,
      "receivedUpvotes": 5,
      "receivedDownvotes": 1,
      "buckets": [ { "bucket": "2026-11-01T14:00:00Z", "comments": 2, "upvotes": 1, "downvotes": 0 } ],
      "partners": [ { "userId": "456", "replies": 1, "upvotes": 1, "downvotes": 0 } ]
    }
  ]
}
```

| Field | Description |
|-------|-------------|
| `displayName`, `userName` | From the user's comments in the thread; `null` for users who only voted. |
| `replies` | The user's comments that answer another comment. |
| `receivedReplies`, `receivedUpvotes`, `receivedDownvotes` | Reactions to the user's comments. |
| `buckets` | UTC windows with activity, oldest first. Comments by post time, votes cast by ingestion time. |
| `partners` | The users this one replied to or voted on: the 50 with the most, plus everyone else it replied to. Reactions to oneself are not listed. |

Votes come from `votesWithTime`: the current vote of each (comment, voter) pair, so retracted votes are absent and
votes cast before that collection existed are not counted.

`404 Not Found` (empty body) when the thread is not in `threads`.

---

## `GET /api/threads/{threadId}/stats`

Returns the thread's activity counters in time buckets, oldest first.

```
GET /api/threads/{threadId}/stats?hours={n}&bucketMinutes={m}
```

### Route & query parameters

| Name       | In    | Type   | Required | Default | Description                                                             |
|------------|-------|--------|----------|---------|-------------------------------------------------------------------------|
| `threadId` | route | string | yes      | —       | Disqus thread id.                                                       |
| `hours`    | query | int    | no       | `0`     | When `> 0`, only buckets whose **start** is within the last `n` hours (UTC, relative to request time) are returned. `0` or omitted returns every bucket stored for the thread. |
| `bucketMinutes` | query | int | no     | `10`    | Width of a bucket: `10` reads the stored counters; `1`, `2` or `5` count the thread's comments (post time) and `votesWithTime` (ingestion time), so `votes` are the current votes, not every vote cast. Anything else is `400`. |

### Response `200 OK`

```json
[
  { "bucket": "2026-11-01T13:50:00Z", "comments": 3, "votes": 0 },
  { "bucket": "2026-11-01T14:00:00Z", "comments": 7, "votes": 4 },
  { "bucket": "2026-11-01T14:10:00Z", "comments": 2, "votes": 9 }
]
```

| Field      | Type           | Description                                                                 |
|------------|----------------|-----------------------------------------------------------------------------|
| `bucket`   | datetime (UTC) | Start of the 10-minute window (`:00`, `:10`, `:20`, … minutes, seconds `00`). |
| `comments` | int            | Comments processed for the thread whose **post time** falls in the window.  |
| `votes`    | int            | Votes cast (up **or** down) on the thread's comments, bucketed by **ingestion time**. |

- The array is **sorted ascending by `bucket`**.
- Only buckets with activity exist — **gaps are not filled**. A window with no comments or votes
  is simply absent; clients plotting a continuous axis should zero-fill.
- A bucket is present as soon as either counter is non-zero; the other counter is then `0`.
- An existing thread with no recorded activity returns `[]`.

### Response `404 Not Found`

The thread is not in the `threads` collection. Empty body.

### Example

```bash
# Everything recorded for the thread
curl "https://<host>/api/threads/9988776655/stats"

# Last 6 hours only
curl "https://<host>/api/threads/9988776655/stats?hours=6"
```

---

## `GET /api/threads/by-forum/{forumId}`

The newest threads of one forum, regardless of age, ordered by `created` descending. Returns a JSON array of
[Thread objects](#thread-object).

### Route & query parameters

| Name      | In    | Type           | Required | Default | Description |
|-----------|-------|----------------|----------|---------|-------------|
| `forumId` | route | string         | yes      | —       | Disqus forum ID (short name), the `disqusId` of a watched forum. |
| `limit`   | query | integer        | no       | `20`    | Maximum number of threads, 1–200. |
| `before`  | query | datetime (UTC) | no       | —       | Only threads created before this time. For the next page, pass the `created` of the last thread you received. |

### Responses

| Status | When |
|--------|------|
| `200 OK` | The threads, newest first. Empty array when the forum has no threads, or no more before `before`. |
| `400 Bad Request` | `limit` is outside 1–200, or `before` is not a valid date-time. |

A page with fewer than `limit` threads is the last one.

### Example

```
GET /api/threads/by-forum/exampleforum?limit=2
```

```json
[
  { "threadId": "9988776655", "cleanTitle": "Newest article", "created": "2026-11-27T08:00:00Z", "forumId": "exampleforum", "lastPush": "2026-11-27T09:00:00Z", "commentCount": 12, "...": "..." },
  { "threadId": "9988776600", "cleanTitle": "Previous article", "created": "2026-11-26T17:30:00Z", "forumId": "exampleforum", "lastPush": "2026-11-27T07:45:00Z", "commentCount": 85, "...": "..." }
]
```

Next page: `GET /api/threads/by-forum/exampleforum?limit=2&before=2026-11-26T17:30:00Z`

The query uses the existing `created` index: MongoDB reads threads newest-first and keeps those of the forum, so a
forum with few threads among many newer threads of other forums is slower to page through.

---

## Semantics & caveats

- **How counters are written.** The processor increments `st.<bucket>.c` on every incoming
  comment and `st.<bucket>.v` on every cast vote with a single atomic `$inc` update on the thread
  document in `threads`. Missing buckets are created by the `$inc`; there is
  no read-modify-write, so concurrent comments and votes never clobber each other.
- **Bucket key.** Stored as the UTC window start formatted `yyyy-MM-dd'T'HH:mm'Z'`
  (e.g. `2026-11-01T14:10Z`); the API returns it as a full ISO-8601 datetime.
- **Comment time vs vote time.** Comments are bucketed by their Disqus **post time**
  (`comment.time`). Disqus vote events carry no timestamp, so votes are bucketed by **when the
  backend processed them** — the same convention as `/api/votes/timeline`.
- **Retractions are not counted.** Only `vote = 1` or `-1` increments `votes`. Removing a vote
  (`0`) does not decrement anything, so `votes` is "votes cast", not the net current tally.
- **Re-votes count twice.** A user switching up → down emits two cast events and adds 2 to
  `votes`. Use `votesData` on the comment for the current state.
- **No history before deployment.** Buckets accumulate from the moment the processor runs this
  version; earlier activity is not backfilled. Buckets are written only for threads that already
  exist in `threads` (no upsert), mirroring how `commentCount` is maintained.
- **Growth.** A continuously active thread gains up to 144 buckets per day. The map is excluded
  from every list/search projection so this does not affect those endpoints.
