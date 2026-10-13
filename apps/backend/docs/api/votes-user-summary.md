# Votes — User Vote Summary

Aggregated upvote/downvote counts for a single user over a trailing time window.

- **Received** = votes other users cast on comments **authored by** the given user.
- **Given** = votes the given user cast on **any** comment.

## Endpoint

```
GET /api/votes/user-summary
```

### Query parameters

| Name       | Type   | Required | Default | Description                                   |
|------------|--------|----------|---------|-----------------------------------------------|
| `userId`   | string | yes      | —       | Disqus user id to summarise.                  |
| `daysBack` | int    | no       | `7`     | Size of the trailing window, in days.         |

### Response `200 OK`

```json
{
  "userId": "123456789",
  "daysBack": 7,
  "receivedUpvotes": 412,
  "receivedDownvotes": 37,
  "givenUpvotes": 88,
  "givenDownvotes": 12,
  "receivedUpvotesByUser": { "987": 20, "654": 9 },
  "receivedDownvotesByUser": { "321": 4 },
  "givenUpvotesByUser": { "111": 15, "222": 7 },
  "givenDownvotesByUser": { "333": 12 }
}
```

| Field                     | Type              | Description                                                              |
|---------------------------|-------------------|--------------------------------------------------------------------------|
| `userId`                  | string            | Echoes the requested user id.                                            |
| `daysBack`                | int               | Echoes the window used.                                                  |
| `receivedUpvotes`         | int               | Upvotes on comments the user authored within the window.                 |
| `receivedDownvotes`       | int               | Downvotes on comments the user authored within the window.               |
| `givenUpvotes`            | int               | Upvotes the user cast on comments posted within the window.              |
| `givenDownvotes`          | int               | Downvotes the user cast on comments posted within the window.            |
| `receivedUpvotesByUser`   | map<string,int>   | Voter userId → how many of this user's comments that voter upvoted.      |
| `receivedDownvotesByUser` | map<string,int>   | Voter userId → how many of this user's comments that voter downvoted.    |
| `givenUpvotesByUser`      | map<string,int>   | Author userId → how many of their comments this user upvoted.            |
| `givenDownvotesByUser`    | map<string,int>   | Author userId → how many of their comments this user downvoted.          |

Each `*ByUser` map's values sum to the matching scalar total (e.g. the values of
`receivedUpvotesByUser` sum to `receivedUpvotes`). Users with a zero count are omitted
from the maps. An unknown user, or one with no activity in the window, returns all
scalars `0` and all maps empty (`{}`).

#### Building a Sankey chart

The four maps are the chart's links. Keyed by the counterparty user id, they give both
the endpoints and the flow weight:

- **Received** maps → links **`<key>` → `userId`** (someone voted on this user).
- **Given** maps → links **`userId` → `<key>`** (this user voted on someone).

Use up vs. down maps to colour or stack the two link types.


### Example

```bash
curl "https://<host>/api/votes/user-summary?userId=123456789&daysBack=30"
```

## Semantics & caveats

- The window is applied to each comment's **post time** (`comment.time`), not to the
  time a vote was cast — individual votes carry no timestamp. So **given** counts mean
  "votes this user cast on comments posted in the last N days", not "votes cast in the
  last N days". Keep this in mind when correlating with other time-based metrics.
- **Received** counts are summed over the sizes of each comment's vote arrays; **given**
  counts are the number of in-window comments on which the user appears as a voter.
- Counts reflect current vote state. A vote that was switched (up → down) or removed is
  not double-counted and not retained in history.

## Performance

The two halves use different indexes and run in parallel:

- **Received** (votes on this user's comments) seeks straight to the user via the
  `comment.author.userId` index, then filters the window — it touches only this user's
  comments, not the whole window.
- **Given** (votes this user cast) can't use an index: `votes.up`/`votes.down` are not
  indexed, so it is bounded only by the `comment.time` range and scans the comments posted
  in the window. This is the dominant cost, so latency scales with how many comments were
  posted in the window (larger `daysBack` is proportionally heavier). A multikey index on
  `votes.up` / `votes.down` would be required to make this a seek.


