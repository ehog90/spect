# Comment search — SSE stream

`GET /api/comments/search-v2-sse/{contains}` streams the comments that match a search, newest first, as
Server-Sent Events. Each comment is one event. Paging is keyset-based: pass the cursor of the last comment you received
as `before` to continue after it.

Related: [`comments-last-by-user-sse.md`](comments-last-by-user-sse.md) (same cursor scheme, per-user window).

---

## Request

### Route & query parameters

| Name       | Type    | Required | Default | Description |
|------------|---------|----------|---------|-------------|
| `contains` | string  | no       | `AND`   | How the `texts` are combined: `AND` (all must match) or `OR` (any may match). |
| `userIds`  | string[] | no     | —       | Repeat the parameter to restrict to these authors, e.g. `userIds=a&userIds=b`. |
| `forumIds` | string[] | no     | —       | Repeat the parameter to restrict to these forums. |
| `texts`    | string[] | no     | —       | Repeat the parameter for each search term. Matching is a case-insensitive regular expression on the message. |
| `limit`    | integer | no       | `100`   | Maximum number of comments in the stream. `0` means no limit. |
| `before`   | string  | no       | —       | Keyset cursor. Pass the cursor of the last comment you received to continue after it. Omit it to start from the newest match. See [Building a `before` cursor](#building-a-before-cursor). |

At least one of `userIds`, `texts` or `forumIds` is required. With `forumIds` only, the stream lists the newest
comments of those forums (release `2026-11-28-2`).

Example: `GET /api/comments/search-v2-sse/AND?userIds=abc123&texts=refund&limit=50`

## Response

### `200 OK`

Content type `text/event-stream`. Every event has only a `data:` line, followed by a blank line. The `data` value is
one comment object as JSON:

```
data: {"commentBody":{"time":"2026-11-16T09:12:04Z","disqusId":"disqus-123", "...": "..."}, "...": "..."}

data: {"commentBody":{"time":"2026-11-15T18:40:51Z","disqusId":"disqus-118", "...": "..."}, "...": "..."}

```

- Events are ordered by `commentBody.time` descending. Ties are broken by `commentBody.disqusId` descending.
- The stream ends when there are no more matches, or when `limit` matches have been sent. The server then closes the
  connection. There is no end marker and no next-cursor field.
- To stop early, close the connection (for example, abort the `fetch`).

### Errors

| Status | When |
|--------|------|
| `400 Bad Request` | `before` is present but is not a valid cursor. |

## Paging

A page is the stream for one request, capped by `limit`. To read the next page, open a new stream with `before` set to
the cursor of the last comment you received. Stop when a stream sends fewer than `limit` events, or sends none.

```ts
async function* searchPages(path: string, params: URLSearchParams, limit = 100) {
  let before: string | null = null;

  while (true) {
    const query = new URLSearchParams(params);
    query.set("limit", String(limit));
    if (before) query.set("before", before);

    const res = await fetch(`${path}?${query}`);
    if (!res.ok) throw new Error(`SSE request failed: ${res.status}`);

    const page: any[] = [];
    const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      let end: number;
      while ((end = buffer.indexOf("\n\n")) !== -1) {
        const event = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        const data = event.split("\n").find(l => l.startsWith("data: "));
        if (data) page.push(JSON.parse(data.slice(6)));
      }
    }

    if (page.length === 0) return;
    yield page;
    if (page.length < limit) return;
    const last = page[page.length - 1];
    before = buildBeforeCursor(last.commentBody.time, last.commentBody.disqusId);
  }
}
```

Use `yield` to render each page as it arrives. For results that must appear as soon as each comment arrives, use the
event loop in [`comments-last-by-user-sse.md`](comments-last-by-user-sse.md) instead.

### Building a `before` cursor

The cursor is opaque to the server, but a client can build it from the last comment it received. It is the
URL-safe base64 (no padding) of the string `<ticks>|<disqusId>`. `<ticks>` is the .NET tick count of
`commentBody.time`, which is UTC.

```ts
function buildBeforeCursor(isoTime: string, disqusId: string): string {
  // .NET ticks: 100 ns since 0001-01-01. Unix epoch is 621355968000000000 ticks.
  const ms = BigInt(Date.parse(isoTime));
  const ticks = ms * 10000n + 621355968000000000n;
  const raw = `${ticks}|${disqusId}`;
  return btoa(raw).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
}
```

Use the cursor only as the `before` value of this endpoint. Do not parse it.

## Behaviour notes

- Paging is stable under new posts: a comment posted while you read sorts at the top and does not shift later pages.
  Reconnect from the top to see newer comments.
- Skip-based paging (`offset`) is not supported. Pages are read by cursor only.
- Searching by `texts` alone scans the whole time range, so narrow with `userIds` or `forumIds` when you can.
