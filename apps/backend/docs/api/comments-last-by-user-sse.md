# Comments by user — time-windowed SSE stream

`GET /api/comments/last-by-user-sse/{userId}` streams the comments a user wrote within a time window, newest first,
as Server-Sent Events. Each comment is one event. The window is always applied: the endpoint never returns a user's
full history. Release: `2026-11-17-1`.

Related: [`chronology.md`](chronology.md) (paginated thread tree). The non-streaming endpoint
`GET /api/comments/last-by-user/{userId}` is not time-windowed; see the changelog before using it for large users.

---

## Request

### Route & query parameters

| Name     | Type    | Required | Default | Description |
|----------|---------|----------|---------|-------------|
| `userId` | string  | yes      | —       | Disqus user id of the comment author. |
| `days`   | integer | no       | `7`     | Length of the window in days, counted back from the server's current time (UTC). Values below `1` are raised to `1`; values above `30` are lowered to `30`. Out-of-range values are clamped, not rejected. |
| `before` | string  | no       | —       | Keyset cursor. Pass the cursor of the last comment you received to continue after it. Omit it to start from the newest comment in the window. See [Building a `before` cursor](#building-a-before-cursor). |

Example: `GET /api/comments/last-by-user-sse/abc123?days=14`

## Response

### `200 OK`

Content type `text/event-stream`. Every event has only a `data:` line, followed by a blank line. There are no
`event:` or `id:` fields. The `data` value is one comment object as JSON:

```
data: {"commentBody":{"time":"2026-11-16T09:12:04Z","disqusId":"disqus-123", "...": "..."}, "...": "..."}

data: {"commentBody":{"time":"2026-11-15T18:40:51Z","disqusId":"disqus-118", "...": "..."}, "...": "..."}

```

- Events are ordered by `commentBody.time` descending. Ties are broken by `commentBody.disqusId` descending.
- Only comments with `commentBody.time >= now (UTC) - days` are sent.
- The stream ends when the window has no more comments. The server then closes the connection. There is no end marker.
- The stream has no `limit`. To stop early, close the connection (for example, abort the `fetch`). The server stops
  reading from MongoDB when the client disconnects.

### Errors

| Status | When |
|--------|------|
| `400 Bad Request` | `before` is present but is not a valid cursor. |

## Paging

A stream ends when the window is exhausted, so a single request may not be the whole result. To read everything in
the window, open a new stream with `before` set to the cursor of the last comment you received, and repeat until a
stream sends no events.

```ts
async function readUserWindow(userId: string, days = 7, onComment: (c: unknown) => boolean) {
  let before: string | null = null;

  while (true) {
    const params = new URLSearchParams({ days: String(days) });
    if (before) params.set("before", before);

    const res = await fetch(`/api/comments/last-by-user-sse/${encodeURIComponent(userId)}?${params}`);
    if (!res.ok) throw new Error(`SSE request failed: ${res.status}`);

    let last: any = null;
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
        if (!data) continue;
        last = JSON.parse(data.slice(6));
        if (!onComment(last)) {
          await reader.cancel(); // caller has enough
          return;
        }
      }
    }

    if (!last) return; // window exhausted
    before = buildBeforeCursor(last.commentBody.time, last.commentBody.disqusId);
  }
}
```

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

- The window cutoff is always `now - days`. Paging with `before` never returns comments older than that cutoff.
- A comment posted while you read appears only if it sorts after your cursor in the stream order. Reconnect to see
  newer comments.
- The window start is computed when the request arrives. Two requests made at different times can cover different
  windows.
