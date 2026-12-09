# Comment search — SSE stream

`GET /api/comments/search-v2-sse/{contains}` (or `GET /api/comments/search-v2-sse`) streams the comments that match a search, newest first, as
Server-Sent Events. Each comment is one event. Paging is keyset-based: pass the cursor of the last comment you received
as `before` to continue after it.

Related: [`comments-last-by-user-sse.md`](comments-last-by-user-sse.md) (same cursor scheme, per-user window).

---

## Request

### Route & query parameters

| Name       | Type    | Required | Default | Description |
|------------|---------|----------|---------|-------------|
| `contains` | string  | no       | `AND`   | Route segment, optional. How the `texts` are combined: `AND` (all must match) or `OR` (any may match). Ignored with `query`. |
| `userIds`  | string[] | no     | —       | Repeat the parameter to restrict to these authors, e.g. `userIds=a&userIds=b`. |
| `forumIds` | string[] | no     | —       | Repeat the parameter to restrict to these forums. |
| `texts`    | string[] | no     | —       | Simple search. Repeat the parameter for each search term. Matching is a case-insensitive regular expression on the message. Cannot be combined with `query`. |
| `query`    | string (JSON) | no | —       | Compound search: a [text query object](#text-query-object) as URL-encoded JSON, for example `query=%7B%22contains%22%3A%22ad%C3%B3%22%7D` for `{"contains":"adó"}`. Cannot be combined with `texts`. Release `2026-11-28-6`. |
| `limit`    | integer | no       | `100`   | Maximum number of comments in the stream. `0` means no limit. |
| `before`   | string  | no       | —       | Keyset cursor. Pass the cursor of the last comment you received to continue after it. Omit it to start from the newest match. See [Building a `before` cursor](#building-a-before-cursor). |

Every criterion is optional. With `forumIds` only, the stream lists the newest comments of those forums (release
`2026-11-28-2`). Without any criterion, it lists the newest comments of all forums (release `2026-11-28-7`); the
`comment.time` index serves it newest-first and `limit` stops the scan. An empty `query` (`{}`, `null`,
`{ "and": [] }` or `{ "or": [] }`) counts as no text condition.

Example: `GET /api/comments/search-v2-sse/AND?userIds=abc123&texts=refund&limit=50`

### Text query object

`query` describes any boolean condition on the comment text. Every node has **exactly one** of these keys:

| Node | Matches a comment when |
|------|------------------------|
| `{ "contains": "adó" }` | the text appears **anywhere** in the message, case-insensitively, also inside a longer word (`adó` matches "Adóemelés", "adót"). It is containment, not equality, and the text is plain text, never a regular expression. |
| `{ "not": node }` | the node does not match. `{ "not": { "contains": "nyugdíj" } }`: the message does not contain "nyugdíj". |
| `{ "and": [node, …] }` | every node matches. |
| `{ "or": [node, …] }` | at least one node matches. |

Nodes nest freely. A single `{ "contains": "…" }` is a complete query. Only at the top level, an empty query (`{}`,
`null`, `{ "and": [] }`, `{ "or": [] }`) means no text condition; an empty node inside another one is an error.

```ts
export type CommentTextQuery =
   | { contains: string }
   | { not: CommentTextQuery }
   | { and: CommentTextQuery[] }
   | { or: CommentTextQuery[] };
```

Example: comments that mention "adó" or "járulék" but not "nyugdíj":

```json
{ "and": [ { "or": [ { "contains": "adó" }, { "contains": "járulék" } ] }, { "not": { "contains": "nyugdíj" } } ] }
```

```ts
const query = { and: [{ or: [{ contains: 'adó' }, { contains: 'járulék' }] }, { not: { contains: 'nyugdíj' } }] };
const params = new URLSearchParams({ query: JSON.stringify(query), limit: '50' });
userIds.forEach(id => params.append('userIds', id));
fetch(`/api/comments/search-v2-sse?${params}`);
```

**Validation and normalisation.** The server validates and normalises the query before it queries the database, so
equal conditions run the same database query:

- Texts are trimmed, inner whitespace is collapsed and they are lower-cased (matching is case-insensitive anyway).
  Every text must have 2-100 characters.
- `not` is pushed down to the texts (De Morgan): `not(and(a, b))` becomes `or(not a, not b)`, `not(or(a, b))`
  becomes `and(not a, not b)`, `not(not a)` becomes `a`.
- Nested `and` in `and` and `or` in `or` are flattened, repeated nodes are removed, and a group of one node becomes
  that node.
- `and(a, not a)` can never match: it is dropped from an `or`, and the query is rejected when nothing is left.
  `or(a, not a)` matches everything and is rejected.
- Limits: at most 20 different texts, 100 nodes and 6 levels of nesting.
- A query of exclusions only (for example `{ "not": { "contains": "autó" } }`, or an `or` with a `not` branch) would
  scan the whole archive, so it needs `userIds` or `forumIds`.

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
| `400 Bad Request` | `query` is not a valid text query object, breaks a limit above, is combined with `texts`, or only excludes texts without `userIds` / `forumIds`. The body is a plain-text explanation, for example `query.and[1] must have exactly one of contains, not, and, or.` |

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

---

## Regoring search

`GET /api/comments/search-regorings-sse/{contains?}` streams regorings (comments that mention the regor keywords,
saved separately from the other comments) with the same parameters, text query object, validation, paging
(`before`) and event format as `search-v2-sse`. Every criterion is optional: without any, it streams the newest
regorings of all forums. Release `2026-11-29-1`. The MCP tools `search_regorings` and `build_regoring_search` and the
chat's `regoringSearches` block use the same rules; the REST API, the MCP server and the chat share them in
`CommentSearchCriteria` (`SpectBackend.Core`).
