# Votes — Forum Engagement Relations

All engagement relations between users in a single forum over a trailing time window.
Every relation is directed **actor → recipient** and keyed for a Sankey / graph view:
the outer key is the acting user (link source), the inner key is the user acted on
(link target), the value is the count in the window.

Two kinds of relation are returned:

- **Votes** — voter → author of the comment voted on (up and down kept separate).
- **Replies** — replier → author of the comment replied to, resolved from each reply's
  parent commentId.

This is the whole-forum counterpart of
[`/api/votes/user-summary`](votes-user-summary.md).

## Endpoint

```
GET /api/votes/forum-relations
```

### Query parameters

| Name       | Type   | Required | Default | Description                             |
|------------|--------|----------|---------|-----------------------------------------|
| `forumId`  | string | yes      | —       | Forum to summarise.                     |
| `daysBack` | int    | no       | `7`     | Size of the trailing window, in days.   |

### Response `200 OK`

```json
{
  "forumId": "exampleforum",
  "daysBack": 7,
  "totalUpvotes": 1840,
  "totalDownvotes": 265,
  "totalReplies": 930,
  "upvotesByVoter":   { "111": { "222": 8, "333": 3 }, "444": { "222": 1 } },
  "downvotesByVoter": { "555": { "222": 4 } },
  "repliesByReplier": { "111": { "222": 5 }, "666": { "222": 2, "333": 1 } },
  "activity": [{ "bucket": "2026-05-01T14:00:00Z", "comments": 12, "upvotes": 40, "downvotes": 9 }],
  "commentsByUser": { "111": 7, "222": 3 }
}
```

| Field              | Type                         | Description                                                               |
|--------------------|------------------------------|---------------------------------------------------------------------------|
| `forumId`          | string                       | Echoes the requested forum.                                               |
| `daysBack`         | int                          | Echoes the window used.                                                   |
| `totalUpvotes`     | int                          | All upvotes cast in the forum within the window.                          |
| `totalDownvotes`   | int                          | All downvotes cast in the forum within the window.                        |
| `totalReplies`     | int                          | All replies posted in the forum within the window (with a resolvable parent). |
| `upvotesByVoter`   | map<string, map<string,int>> | Voter userId → (author userId → upvotes that voter gave that author).     |
| `downvotesByVoter` | map<string, map<string,int>> | Voter userId → (author userId → downvotes that voter gave that author).   |
| `repliesByReplier` | map<string, map<string,int>> | Replier userId → (parent-comment author userId → number of replies sent). |
| `activity`         | array                        | Comments, upvotes and downvotes per hour of **comment post time** (UTC), oldest first; empty hours omitted. |
| `commentsByUser`   | map<string,int>              | Author userId → comments posted in the window.                            |

Each map is `actor → (recipient → count)`. A map's values sum to the matching total
(`upvotesByVoter` → `totalUpvotes`, `repliesByReplier` → `totalReplies`, etc.). Zero-count
pairs are omitted; a forum with no activity returns all maps empty (`{}`).

### Example

```bash
curl "https://<host>/api/votes/forum-relations?forumId=exampleforum&daysBack=30"
```

### Building a Sankey chart

Each inner entry is one link: `map[actor][recipient] = n` → a link **`actor` → `recipient`**
of weight `n`. Use the three maps to colour or stack the link types (upvote / downvote /
reply) between the same pair of users.

## Semantics & caveats

- **Window.** Applied to each comment's **post time** (`comment.time`). For votes that means
  votes on comments *posted* in the last N days (individual votes carry no timestamp); for
  replies it means replies *posted* in the last N days.
- **Reply resolution.** A reply's target is the author of its parent comment, found by the
  parent's commentId. Replies whose parent is no longer in the collection are dropped (and
  excluded from `totalReplies`). The parent itself may be older than the window — only the
  reply must fall inside it.
- **Self relations.** A user replying to their own comment appears as a self-loop
  (`actor === recipient`); not filtered. Self-votes aren't possible on Disqus.
- Counts reflect current vote state (a switched or removed vote is not retained in history).
- This is the **whole forum**, so the response grows with activity and the number of
  distinct actor→recipient pairs — a busy forum over a long window can be large.

## Performance

- **Votes** rely only on the ascending `comment.time` index: one `$gte` range scan (narrowed
  to `forum`) feeds a single `$facet` that derives both up and down relations.
- **Replies** do a second range scan over the forum's replies, then resolve each parent's
  author with a `$lookup` on `comment.disqusId` (an indexed point lookup — the same key the
  app already queries single comments by).

Cost scales with how many comments / replies were posted in the forum during the window.
