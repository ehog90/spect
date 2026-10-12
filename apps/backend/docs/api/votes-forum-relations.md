# Votes — Forum Vote Relations

Every directed vote relation between users in a single forum over a trailing time window.
A relation is **voter → author**: the user who cast the vote → the author whose comment was
voted on. This is the whole-forum counterpart of
[`/api/votes/user-summary`](votes-user-summary.md) and is built for a forum-wide Sankey /
graph view.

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
  "upvotesByVoter": {
    "111": { "222": 8, "333": 3 },
    "444": { "222": 1 }
  },
  "downvotesByVoter": {
    "555": { "222": 4 }
  }
}
```

| Field              | Type                        | Description                                                            |
|--------------------|-----------------------------|------------------------------------------------------------------------|
| `forumId`          | string                      | Echoes the requested forum.                                            |
| `daysBack`         | int                         | Echoes the window used.                                                |
| `totalUpvotes`     | int                         | All upvotes cast in the forum within the window.                       |
| `totalDownvotes`   | int                         | All downvotes cast in the forum within the window.                     |
| `upvotesByVoter`   | map<string, map<string,int>>| Voter userId → (author userId → upvotes that voter gave that author).  |
| `downvotesByVoter` | map<string, map<string,int>>| Voter userId → (author userId → downvotes that voter gave that author).|

The nested maps are the relations: outer key = **voter** (`v`), inner key = **author**
(`a`), value = how many of that author's comments the voter up/down-voted in the window.
`totalUpvotes` equals the sum of all inner values of `upvotesByVoter` (likewise for down).
Zero-count pairs are omitted; a forum with no activity returns both maps empty (`{}`).

### Example

```bash
curl "https://<host>/api/votes/forum-relations?forumId=exampleforum&daysBack=30"
```

### Building a Sankey chart

Each inner entry is one link: `upvotesByVoter[v][a] = n` → a link **`v` → `a`** of weight
`n` (an upvote flow); `downvotesByVoter` gives the downvote flows. Use the two maps to
colour or stack up vs. down links.

## Semantics & caveats

- The window is applied to each comment's **post time** (`comment.time`); individual votes
  carry no timestamp. So relations cover votes on comments *posted* in the last N days.
- Counts reflect current vote state (a switched or removed vote is not retained in history).
- This is the **whole forum**, so the response grows with forum activity and the number of
  distinct voter→author pairs — a busy forum over a long window can be large.

## Performance

Relies only on the existing ascending `comment.time` index: a single `$gte` range scan
bounds the work to comments newer than the cutoff (further narrowed to `forum`), and one
`$facet` derives both the up and down relations in the same pass. Cost scales with how many
comments were posted in the forum during the window.
