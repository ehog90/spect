# Votes — Activity Timeline

A merged, time-ordered stream of **votes cast**, **comments posted**, and **replies** over a
trailing window, so the UI can replay activity along an elapsed-time slider. Every event carries
the `time` it occurred; the client scrubs a single slider over `[from, to]` and reveals each event
as its `time` is passed.

A **reply** is a comment that has a parent, emitted as its own `reply` event (not `comment`),
carrying the comment it answers (`parentCommentId`) and that parent's author (`recipientUserId`) —
mirroring a vote's voter → recipient.

Votes come from the `votesWithTime` collection, which keeps **one entry per (comment, voter)** —
the voter's *current* vote. Re-voting updates it in place; a retraction removes it. So the stream
shows votes being added (and switched), never retracted ones.

Related: whole-forum aggregates live in [`/api/votes/forum-relations`](votes-forum-relations.md);
per-user aggregates in [`/api/votes/user-summary`](votes-user-summary.md).

## Endpoint

```
GET /api/votes/timeline
```

### Query parameters

| Name      | Type   | Required | Default | Description                                              |
|-----------|--------|----------|---------|----------------------------------------------------------|
| `forumId` | string | no       | —       | Scope to one forum. Omit for **all** forums.             |
| `minutes` | int    | no       | `1440`  | Size of the trailing window, in minutes (`1440` = 24h).  |

### Response `200 OK`

```json
{
  "forumId": "exampleforum",
  "from": "2026-10-13T09:00:00Z",
  "to": "2026-10-14T09:00:00Z",
  "totalVotes": 2,
  "totalComments": 1,
  "totalReplies": 1,
  "events": [
    {
      "type": "comment",
      "time": "2026-10-14T08:12:04Z",
      "forumId": "exampleforum",
      "threadId": "9988776655",
      "commentId": "6150000001",
      "voterUserId": null,
      "recipientUserId": null,
      "vote": null,
      "authorUserId": "222",
      "authorDisplayName": "Jane",
      "parentCommentId": null
    },
    {
      "type": "vote",
      "time": "2026-10-14T08:12:40Z",
      "forumId": "exampleforum",
      "threadId": "9988776655",
      "commentId": "6150000001",
      "voterUserId": "111",
      "recipientUserId": "222",
      "vote": 1,
      "authorUserId": null,
      "authorDisplayName": null,
      "parentCommentId": null
    },
    {
      "type": "reply",
      "time": "2026-10-14T08:14:20Z",
      "forumId": "exampleforum",
      "threadId": "9988776655",
      "commentId": "6150000002",
      "voterUserId": null,
      "recipientUserId": "222",
      "vote": null,
      "authorUserId": "333",
      "authorDisplayName": "Bob",
      "parentCommentId": "6150000001"
    },
    {
      "type": "vote",
      "time": "2026-10-14T08:15:03Z",
      "forumId": "exampleforum",
      "threadId": "9988776655",
      "commentId": "6150000001",
      "voterUserId": "444",
      "recipientUserId": "222",
      "vote": -1,
      "authorUserId": null,
      "authorDisplayName": null,
      "parentCommentId": null
    }
  ]
}
```

| Field           | Type               | Description                                                        |
|-----------------|--------------------|--------------------------------------------------------------------|
| `forumId`       | string \| null     | Echoes the requested forum (`null` when querying all forums).      |
| `from`          | datetime (UTC)     | Start of the window (`to − minutes`).                              |
| `to`            | datetime (UTC)     | End of the window (server time the request was handled).           |
| `totalVotes`    | int                | Number of `vote` events in `events`.                               |
| `totalComments` | int                | Number of top-level `comment` events in `events`.                  |
| `totalReplies`  | int                | Number of `reply` events in `events`.                              |
| `events`        | array              | All events, **ascending by `time`**. See below.                    |

#### Event object

Every event has `type`, `time`, `forumId`, `threadId`, `commentId`. The remaining fields are
populated per type; **fields not relevant to the event's type are `null`** (they are present in
the JSON, not omitted).

| Field               | Type           | Present for    | Description                                               |
|---------------------|----------------|----------------|-----------------------------------------------------------|
| `type`              | string         | all            | `"vote"`, `"comment"`, or `"reply"`.                      |
| `time`              | datetime (UTC) | all            | When the event occurred — the value to position on the slider. |
| `forumId`           | string         | all            | Forum of the comment.                                     |
| `threadId`          | string         | all            | Thread of the comment.                                    |
| `commentId`         | string         | all            | Disqus id of the comment voted on / posted / replied with. |
| `voterUserId`       | string         | vote           | User who cast the vote.                                   |
| `recipientUserId`   | string         | vote, reply    | Vote: author of the voted comment. Reply: author of the parent comment (best-effort — `null` if the parent predates the window). |
| `vote`              | int            | vote           | `1` (up) or `-1` (down). Retractions never appear.        |
| `authorUserId`      | string         | comment, reply | User who posted the comment / reply.                      |
| `authorDisplayName` | string         | comment, reply | Display name of that author.                              |
| `parentCommentId`   | string         | reply          | The comment this reply answers.                           |

### Example

```bash
# Last 2 hours in one forum
curl "https://<host>/api/votes/timeline?forumId=exampleforum&minutes=120"

# Last 24 hours across all forums
curl "https://<host>/api/votes/timeline?minutes=1440"
```

### Driving a slider (UI)

1. Fetch once for the chosen window; keep `events`, `from`, `to`.
2. Map the slider position to a cursor time `cur ∈ [from, to]`.
3. Show every event with `time <= cur`. Since `events` is sorted ascending, this is a prefix of
   the array — advance an index as `cur` grows instead of re-scanning.
4. To animate "live", step `cur` forward on a timer; new events surface as their `time` is reached.

For a running vote tally per comment, fold the `vote` events up to `cur`, keyed by `commentId`
(and optionally `voterUserId`): `+1` → up, `-1` → down. Each voter appears at most once per comment
(see below), so no dedup is needed.

## Semantics & caveats

- **Vote uniqueness.** `votesWithTime` holds at most one row per `(commentId, voterId)`. A user
  switching their vote updates that row's `vote` and `time` (so it re-surfaces later on the
  slider at the new time); a **retraction deletes it**, so retracted votes are absent from the
  stream entirely.
- **Vote time is ingestion time** (UTC, when the backend processed the vote). Disqus vote events
  carry no timestamp of their own, so this is the closest available "when". Comment and reply time
  is the Disqus **post time** (`comment.time`), also treated as UTC.
- **Comment vs reply.** Both come from the comments collection; an event is a `reply` when the
  comment has a parent, otherwise a top-level `comment`. The reply's `recipientUserId` (parent
  author) is resolved from comments **inside the same window** — if the parent was posted earlier
  than `from`, it isn't fetched and `recipientUserId` is `null` (the `parentCommentId` is always
  present). Each event's `commentId` is the comment/reply's own id.
- **Window reference.** `from`/`to` and both event streams are filtered against the same UTC
  cutoff (`to − minutes`).
- **No pagination.** The full window is returned in one response. A long window on a busy forum
  (or all forums) can be large — prefer short windows for the slider and widen on demand.
- **Mixed scope.** Omitting `forumId` merges activity across every forum into one stream; events
  still carry their own `forumId` so the client can colour or filter by forum.

## Performance

- **Votes** use the compound `{ forumId, ts }` index on `votesWithTime`: a forum-scoped query is an
  equality-prefix + time-range scan (optimal); an all-forums query falls back to a scan over the
  window. Uniqueness and the per-vote upsert/delete ride the composite `_id` (`{commentId, voterId}`),
  so no extra index.
- **Comments & replies** use the existing ascending `comment.time` index: one range scan over the
  window, narrowed to `forum` when given; the heavy `images` field is projected out. Replies are
  split out and their parent author resolved in memory from that same result set — no extra query.

Cost scales with how many votes, comments, and replies fell inside the window.
