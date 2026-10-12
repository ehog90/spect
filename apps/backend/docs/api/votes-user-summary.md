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
  "givenDownvotes": 12
}
```

| Field              | Type   | Description                                                        |
|--------------------|--------|--------------------------------------------------------------------|
| `userId`           | string | Echoes the requested user id.                                      |
| `daysBack`         | int    | Echoes the window used.                                            |
| `receivedUpvotes`  | int    | Upvotes on comments the user authored within the window.           |
| `receivedDownvotes`| int    | Downvotes on comments the user authored within the window.         |
| `givenUpvotes`     | int    | Upvotes the user cast on comments posted within the window.        |
| `givenDownvotes`   | int    | Downvotes the user cast on comments posted within the window.      |

An unknown user, or one with no activity in the window, returns the same shape with all counts `0`.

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
