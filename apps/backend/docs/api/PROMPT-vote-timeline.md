# Prompt — Integrate the Spect vote/comment activity timeline

Paste the block below into the consuming project (frontend). It is self-contained: it
describes one new read-only endpoint on the Spect backend and asks for a client plus a
time-slider replay view. Adjust the base URL and framing to your project.

---

We added a read-only JSON endpoint to the Spect backend (`VotesController`, no auth beyond
the existing CORS setup). Build a typed client for it and a **time-slider "replay" view** of
recent activity. The endpoint returns votes and comments from a trailing window, merged into
one stream sorted by time.

## Endpoint

```
GET /api/votes/timeline?forumId=<forum>&minutes=1440
```

- `forumId` (optional string) — scope to one forum, or omit for all forums.
- `minutes` (optional int, default `1440` = 24h) — size of the trailing window.

Response:

```json
{
  "forumId": "exampleforum",
  "from": "2026-10-13T09:00:00Z",
  "to":   "2026-10-14T09:00:00Z",
  "totalVotes": 2,
  "totalComments": 1,
  "events": [
    { "type": "comment", "time": "2026-10-14T08:12:04Z", "forumId": "exampleforum",
      "threadId": "998...", "commentId": "615...",
      "voterUserId": null, "recipientUserId": null, "vote": null,
      "authorUserId": "222", "authorDisplayName": "Jane" },
    { "type": "vote", "time": "2026-10-14T08:12:40Z", "forumId": "exampleforum",
      "threadId": "998...", "commentId": "615...",
      "voterUserId": "111", "recipientUserId": "222", "vote": 1,
      "authorUserId": null, "authorDisplayName": null }
  ]
}
```

- `events` is **ascending by `time`**. Each event is `type: "vote" | "comment"`.
- Every event has `type`, `time` (UTC), `forumId`, `threadId`, `commentId`. Type-specific
  fields are **`null` when not applicable** (present in the JSON, not omitted):
  - **vote**: `voterUserId`, `recipientUserId` (comment author), `vote` (`1` up / `-1` down).
  - **comment**: `authorUserId`, `authorDisplayName`.
- User IDs are opaque Disqus id strings.
- Votes are **unique per (comment, voter)**: switching a vote updates it, **retracting removes
  it** — retracted votes never appear in the stream.

## Deliverables

1. A typed client with DTOs matching the shapes above (a `TimelineEvent` union on `type` is
   convenient).
2. A **time-slider replay view**:
   - Fetch once for the selected `forumId` + `minutes`; keep `events`, `from`, `to`.
   - A slider maps to a cursor time `cur ∈ [from, to]`; show events with `time <= cur`.
     Because `events` is sorted, that's a growing prefix — advance an index, don't re-scan.
   - A play/pause control steps `cur` forward on a timer so activity animates in.
   - Distinguish votes (up vs down) from incoming comments visually.
3. Optional: a running per-comment tally — fold `vote` events up to `cur` keyed by `commentId`
   (`+1`/`-1`); each voter appears at most once per comment, so no dedup needed.
4. Handle the empty case (`events: []`) with an empty state.

## Notes

- Vote `time` is **ingestion time** (Disqus vote events carry no timestamp); comment `time` is
  the Disqus post time. Both are UTC and filtered against the same window cutoff.
- No pagination — the whole window comes back in one response. Keep `minutes` modest for the
  slider (e.g. 60–240) and widen on demand; a long window on a busy/all-forums query is large.
- Omitting `forumId` merges all forums; each event still carries its own `forumId` for
  client-side filtering/colouring.

---

Full backend reference: `docs/api/votes-timeline.md`.
