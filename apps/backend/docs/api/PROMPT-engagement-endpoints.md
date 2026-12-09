# Prompt — Integrate Spect vote & engagement endpoints

Paste the block below into the consuming project (frontend / another service). It is
self-contained: it describes two new read-only endpoints on the Spect backend and asks for
a client + a Sankey visualization. Adjust the base URL and framing to your project.

---

We added two read-only JSON endpoints to the Spect backend (`VotesController`, no auth
beyond the existing CORS setup). Build a typed client for both and a Sankey view on top of
them. Both take a trailing window in days and return user-ID-keyed maps that are already
shaped as Sankey links (`actor → recipient = count`). User IDs are opaque Disqus id
strings; resolve display names separately if needed.

## 1. Per-user vote summary

```
GET /api/votes/user-summary?userId=<disqusUserId>&daysBack=7
```

- `userId` (required, string), `daysBack` (optional int, default 7).
- "Received" = votes on comments the user authored; "Given" = votes the user cast.

Response:

```json
{
  "userId": "123456789",
  "daysBack": 7,
  "receivedUpvotes": 412,
  "receivedDownvotes": 37,
  "givenUpvotes": 88,
  "givenDownvotes": 12,
  "receivedUpvotesByUser":   { "<voterId>": 20 },
  "receivedDownvotesByUser": { "<voterId>": 4 },
  "givenUpvotesByUser":      { "<authorId>": 15 },
  "givenDownvotesByUser":    { "<authorId>": 12 }
}
```

- Scalars are totals; each `*ByUser` map's values sum to the matching scalar.
- Received maps are keyed by the **voter** → Sankey link `voter → userId`.
- Given maps are keyed by the **author voted on** → Sankey link `userId → author`.
- Zero-count users are omitted; an unknown/inactive user returns `0`s and empty maps.

## 2. Forum engagement relations

```
GET /api/votes/forum-relations?forumId=<forum>&daysBack=7
```

- `forumId` (required, string), `daysBack` (optional int, default 7).
- Whole-forum graph of votes **and** replies between all users in the window.

Response:

```json
{
  "forumId": "exampleforum",
  "daysBack": 7,
  "totalUpvotes": 1840,
  "totalDownvotes": 265,
  "totalReplies": 930,
  "upvotesByVoter":   { "<voterId>":  { "<authorId>": 8 } },
  "downvotesByVoter": { "<voterId>":  { "<authorId>": 4 } },
  "repliesByReplier": { "<replierId>": { "<parentAuthorId>": 5 } }
}
```

- Each map is nested `actor → (recipient → count)` — one inner entry = one directed link
  `actor → recipient` of that weight.
  - `upvotesByVoter` / `downvotesByVoter`: voter → author voted on.
  - `repliesByReplier`: replier → author of the comment replied to.
- Each map's values sum to the matching `total*`. Zero-count pairs omitted; empty maps for
  an inactive forum. Self-loops are possible for replies (a user replying to themselves).

## Deliverables

1. A typed client (interfaces/DTOs matching the shapes above) with the two calls.
2. A Sankey chart per endpoint: nodes = users, links = the map entries, with up / down /
   reply links visually distinguished (colour or stacking). For the per-user view, place
   the subject in the middle with received links flowing in and given links flowing out.
3. Handle the empty-maps / unknown-user case gracefully (render an empty state).

## Notes

- The window applies to each comment's **post time**; individual votes have no timestamp.
- Responses for a busy forum over a long window can be large (grows with distinct
  actor→recipient pairs) — paginate or cap client-side if needed.

---

Full backend reference: `docs/api/votes-user-summary.md` and
`docs/api/votes-forum-relations.md`.
