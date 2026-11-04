# Chronology — paginated comment tree

`GET /api/threads/chronology/{threadId}` returns a thread's comments as a tree, one page of root comments at a
time. Each root comment comes with its full reply tree. Release: `2026-11-04-1`.

Related: [`threads.md`](threads.md) (thread object and other thread endpoints). The plain-text export
`GET /api/threads/chronology/{threadId}/txt` is not paginated; see [Text export](#text-export).

---

## Request

### Route & query parameters

| Name     | Type    | Required | Default | Description |
|----------|---------|----------|---------|-------------|
| `threadId` | string | yes | — | Disqus thread id. |
| `limit`  | integer | no | `50` | Number of **root** comments per page. Must be between `1` and `200`. |
| `cursor` | string | no | — | Opaque token from the previous response's `nextCursor`. Omit it to get the first page. Treat it as opaque; do not parse or build it. |

## Response

### `200 OK`

```json
{
  "chronology": [
    {
      "comment": { "...": "the comment object" },
      "children": [
        {
          "comment": { "...": "the comment object" },
          "children": [],
          "level": 1
        }
      ],
      "level": 0
    }
  ],
  "thread": { "...": "the thread object, see threads.md" },
  "participatedUsers": { "user-id-1": 12, "user-id-2": 3 },
  "nextCursor": "MjAyNi0xMS0wNFQxMjowMDowMFp8ZGlzcXVzLTEyMw"
}
```

| Field | Type | Description |
|-------|------|-------------|
| `chronology` | array | Root comments on this page. Each node has `comment`, `children` (replies, recursively), and `level` (`0` for roots, `+1` per reply depth). |
| `thread` | object | The thread object. |
| `participatedUsers` | object \| null | Map of `userId` → number of comments by that user in this thread. **First page only** (request without `cursor`). `null` on every later page. |
| `nextCursor` | string \| null | Pass as `cursor` to get the next page. `null` when this is the last page. |

### Ordering

- Root comments on each page are newest first, by comment time. Ties are broken by Disqus comment id, descending.
- Replies at every depth are newest first, using the same rule.
- A reply is included when it belongs to the same thread and is reachable from a root on the page through `p` links. A reply is never older than its parent, so the thread's window (`time >= thread.created`) is applied to the roots only. Replies whose parent is missing are not reachable, so they are not shown.

### Errors

| Status | When |
|--------|------|
| `400 Bad Request` | `limit` is outside `1`–`200`, or `cursor` is not a valid token. |
| `404 Not Found` | No thread with this `threadId`. |

## Paging

Keep requesting with `cursor` set to the previous `nextCursor` until `nextCursor` is `null`.

```ts
async function readWholeChronology(threadId: string, limit = 50) {
  const roots: unknown[] = [];
  let participatedUsers: Record<string, number> | null = null;
  let cursor: string | null = null;

  do {
    const params = new URLSearchParams({ limit: String(limit) });
    if (cursor) params.set("cursor", cursor);

    const res = await fetch(`/api/threads/chronology/${threadId}?${params}`);
    if (!res.ok) throw new Error(`Chronology request failed: ${res.status}`);

    const page = await res.json();
    roots.push(...page.chronology);
    participatedUsers ??= page.participatedUsers; // first page only
    cursor = page.nextCursor;
  } while (cursor);

  return { chronology: roots, participatedUsers };
}
```

Paging is keyset-based, so a single walk shows each root comment at most once. Root comments that arrive while
you page are newer than the first page and are not part of this walk; fetch again to see them. A reply that
arrives after its root has already been returned is also not shown until you fetch again.

## Behaviour changes from the previous endpoint

- The response used to contain every comment in the thread. It now contains one page of roots and needs the paging loop above.
- `participatedUsers` is no longer on every response. Read it from the first page.
- Replies whose parent comment is missing from the thread are not shown (as before). They are still counted in `participatedUsers`.

## Text export

`GET /api/threads/chronology/{threadId}/txt` returns the full thread as a plain-text file, with no paging and no
`limit` or `cursor` parameters. It is unchanged apart from reading from the `comments-all` collection.
