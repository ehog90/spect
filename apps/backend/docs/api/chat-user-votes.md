# Chat — a user's votes (`userVotes`)

Users can ask the chat ([`POST /api/chat`](chat.md)) what someone upvoted or downvoted in a period:

- "Mit upvote-olt Jinks az elmúlt 5 órában?"
- "Kiket downvote-olt Jinks az elmúlt 3 napban?"
- "Hogyan szavazott ma Jinks?"
- "Fókaúr elmúlt 12 órányi upvote-ja", "Mutasd Jinks mai dánvótjait" (ápvót = upvote, dánvót = downvote)

The answer (and the `done` event) carries a `userVotes` block with the **parameters** only. The chat loads no
data. **The UI loads the votes itself** from [`GET /api/votes/user-votes`](#get-apivotesuser-votes) and shows the
statistics and the voted comments.

By default Claude does not see the votes either, to save tokens. Like comment and regoring searches, it only hands
the block to the client. The `text` is one sentence about what is shown ("Fókaúr elmúlt 12 órájának upvote-jai
láthatók."), with no numbers. Claude reads the statistics only when the user explicitly asks it to work with the
votes ("Hány upvote-ot adott Jinks ma?", "Kiket downvote-olt a legtöbbször?", "Elemezd Jinks szavazatait"). Then the
`text` also answers from the numbers. The block is the same in both cases, and the UI loads and shows it either way.

## `UserVotesBlock`

New field of [`ChatResponse`](chat.md#chatresponse):

```ts
export type ChatResponse = {
   // …existing fields…
   /** Empty array when the answer is not about votes; never null. */
   userVotes: UserVotesBlock[];
};

/** Parameters of `GET /api/votes/user-votes`. */
export type UserVotesBlock = {
   /** Disqus user ID of the voter. */
   userId: string;
   /** `up` = upvotes only, `down` = downvotes only, `all` = both. */
   vote: 'all' | 'up' | 'down';
   /** Window start (inclusive), ISO 8601. Fixed when the answer was written. */
   from: string;
   /** Window end (exclusive), ISO 8601. */
   to: string;
   /** The hours the user asked for ("az elmúlt 5 órában" → 5), for the label. `null` when a fixed period was given. */
   lastHours: number | null;
   /** How many voted comments to list (0-200, 50 by default). */
   limit: number;
};
```

Load it with the block's `from` and `to`, **not** with `lastHours`. That way a conversation reopened later
(`GET /api/chat/conversations/{id}`) shows the same period as when it was answered:

```
GET /api/votes/user-votes?userId={userId}&vote={vote}&from={from}&to={to}&limit={limit}
```

Use `lastHours` only for the title ("elmúlt 5 óra"). A "Frissítés" button can reload it with
`lastHours={lastHours}` instead of `from`/`to`, to get the window ending now.

There is one block per user and `vote`. A question about two users ("Hogyan szavazott Jinks és Kitler ma?") has two
blocks; show each one separately.

Example `done` payload for "Mit upvote-olt Jinks az elmúlt 5 órában?":

```json
{
  "conversationId": "0aa1…",
  "text": "Jinks elmúlt 5 órájának upvote-jai láthatók.",
  "users": [], "comments": [], "threads": [],
  "userImages": [], "cadreSheets": [], "wordClouds": [], "slidingWordClouds": [], "heatmaps": [],
  "commentSearches": [], "regoringSearches": [], "forumActivities": [],
  "backfillChoices": [], "disqusBlockChoices": [],
  "userVotes": [{
    "userId": "12345",
    "vote": "up",
    "from": "2026-11-30T07:30:00+00:00",
    "to": "2026-11-30T12:30:00+00:00",
    "lastHours": 5,
    "limit": 50
  }],
  "stopReason": "end_turn",
  "summary": "Jinks upvote-jai"
}
```

## `GET /api/votes/user-votes`

Returns what a user upvoted and/or downvoted on comments posted in a window: statistics and the newest voted
comments.

| Name        | Type    | Required | Default | Description |
|-------------|---------|----------|---------|-------------|
| `userId`    | string  | yes      | —       | Disqus user ID of the voter. |
| `vote`      | string  | no       | `all`   | `all`, `up` or `down`. |
| `from`      | string  | no       | —       | Window start (inclusive), ISO 8601. Values without an offset are read as UTC. |
| `to`        | string  | no       | now     | Window end (exclusive), ISO 8601. Needs `from`. |
| `lastHours` | number  | no       | `24`    | Look back this many hours from now. Use either `lastHours` or `from`/`to`, not both. |
| `limit`     | int     | no       | `50`    | Voted comments to return, 0-200. The statistics always count every vote. |

The window is at most 31 days. `400 Bad Request` (plain text message) for a missing `userId`, an invalid `vote`,
both `lastHours` and `from`/`to`, `from` not before `to`, or a window over 31 days.

### Response `200 OK`

```ts
import { Comment } from '@app/types/comment.type';

export type UserVotes = {
   userId: string;
   /** The window actually used, ISO 8601 UTC. */
   from: string;
   to: string;
   vote: 'all' | 'up' | 'down';

   /** Comments the user upvoted in the window. `0` when vote is `down`. */
   upvotes: number;
   /** Comments the user downvoted in the window. `0` when vote is `up`. */
   downvotes: number;
   /** Different authors the user voted on (also those not in `authors`). */
   authorCount: number;

   /** The authors voted on most (upvotes + downvotes, then upvotes), at most 20. */
   authors: VotedAuthor[];
   /** Votes per forum, most votes first. Every forum with a vote. */
   forums: VotedForum[];
   /** The threads voted in most, at most 10. */
   threads: VotedThread[];

   /** Hours per timeline bucket: `1` for windows up to 48 hours, otherwise `24` (whole UTC days). */
   bucketHours: 1 | 24;
   /** Votes per bucket of comment post time, oldest first. Contiguous: empty buckets have zeros. */
   timeline: VoteBucket[];

   /** The voted comments, newest first, at most `limit`. */
   comments: UserVoteComment[];
   /** `true` when more comments were voted on than listed. */
   commentsTruncated: boolean;
};

export type VotedAuthor = {
   authorUserId: string;
   /** The Disqus display name on the newest voted comment. Prefer the user's own name (see below). */
   authorDisplayName: string | null;
   upvotes: number;
   downvotes: number;
};

export type VotedForum = { forumId: string; upvotes: number; downvotes: number };

export type VotedThread = {
   threadId: string;
   threadName: string | null;
   threadLink: string | null;
   forumId: string | null;
   upvotes: number;
   downvotes: number;
};

export type VoteBucket = {
   /** Bucket start, ISO 8601 UTC. The bucket ends `bucketHours` later. */
   start: string;
   upvotes: number;
   downvotes: number;
};

export type UserVoteComment = {
   vote: 'up' | 'down';
   /** The comment, the same object `GET /api/comments/{commentId}` returns (text, author, thread, images, votesData). */
   comment: Comment;
};
```

Rules:

- **The window is the comments' post time.** Votes have no time of their own. "The last 5 hours" means votes on
  comments posted in the last 5 hours; a vote cast today on a comment from last week is not counted. Show it as a
  hint under the title: *"A kommentek írási ideje alapján"*.
- Each comment counts once: a user has at most one vote on a comment. Votes are the current state. A removed vote is
  not counted, and a switched vote counts as its new direction.
- `upvotes + downvotes` is the number of voted comments. The values in `forums` and `timeline` add up to these
  totals. The values in `authors` and `threads` add up to them only when nothing was cut off (compare
  `authors.length` with `authorCount`).
- `comments` can be shorter than `upvotes + downvotes`: when `commentsTruncated` is set, or when a comment is no
  longer in the archive. Never compute statistics from `comments`.
- An unknown user, or one with no votes in the window, gets zeros, empty lists and a timeline of zero buckets. Show
  an empty state ("Nincs szavazat ebben az időszakban"), not an error.
- `authorDisplayName` is only the Disqus display name. When the UI has the user's own name (custom name, then the
  first of `otherNames`, then the Disqus name), show that, as everywhere else.
- The query checks every comment posted in the window (`votes.up` / `votes.down` are not indexed). A 31-day window
  takes noticeably longer than 5 hours, so show a loading state.

## Suggested UI

One card per block, under the answer text:

1. **Header**: the voter's name (from `userId`), the period ("elmúlt {lastHours} óra", or `from` – `to` in the
   viewer's time zone when `lastHours` is `null`) and the filter (`vote`: *Upvote-ok* / *Downvote-ok* /
   *Szavazatok*), with the post-time hint.
2. **Totals**: two stat tiles, upvotes (green, ▲) and downvotes (red, ▼). Hide the tile the filter excludes
   (`vote: 'up'` → no downvote tile). Show `authorCount` as a third, smaller figure.
3. **Timeline**: a bar chart of `timeline` (up and down stacked, or down below the axis). Hour labels for
   `bucketHours: 1`, day labels for `24`, converted from UTC to the viewer's time zone.
4. **Top authors**: a horizontal bar list of `authors`. A click opens `/cadre-sheet/{authorUserId}`. When
   `authorCount > authors.length`, add "+ N további".
5. **Forums / threads**: compact lists of `forums` (names from the watched forums) and `threads` (title linked to
   `threadLink`). Hide the forum list when there is only one forum.
6. **Comments**: `comments` with the existing comment component, newest first, each marked with its vote (▲ / ▼
   badge or a coloured left border). With `vote: 'all'`, offer a client-side filter (Mind / Upvote / Downvote). When
   `commentsTruncated` is set, end the list with "Az utolsó {comments.length} szavazott komment látható a
   {upvotes + downvotes}-ból"; a "Több" button can reload with a higher `limit` (up to 200).

## How it works (for reference)

- One aggregation on `comments-all` matches the comments posted in the window that have the user in `votes.up` or
  `votes.down`. It walks the `comment.time` index newest first and projects each match to a few fields: comment ID,
  time, forum, thread, author, and the direction. No text, no images, no other voters.
- The result is read with a **cursor**, batch by batch, and **reduced** into the counters. Only the counters and the
  first `limit` comment IDs stay in memory. The API then loads those comments in one query.
- The chat does not call it without `process`: it builds the block from Claude's `get_user_votes` arguments. With
  `process`, it calls the MCP tool `get_user_votes` (the same query), and Claude gets the statistics without the
  comment list.

---

# Chat — votes a user received (`userVotesReceived`) and the vote balance (`userVoteBalances`)

Two more vote blocks work the same way as `userVotes`: the block carries only the parameters, the UI loads the data
itself, and by default Claude does not see it (the `text` is one sentence, with no numbers). Claude reads the
statistics only when the user asks it to work with the numbers. The window rules are the same: `from`/`to` (or
`lastHours`), at most 31 days, applied to the **post time of the comments** voted on.

| Block | When | Endpoint |
|-------|------|----------|
| `userVotesReceived` | How many upvotes / downvotes someone **got**, and from whom ("Hány upvote-ot kapott Jinks ma?", "Kik downvote-olták Jinks-et az elmúlt 3 napban?", "Kitől kapott dánvótot Jinks?") | [`GET /api/votes/user-votes-received`](#get-apivotesuser-votes-received) |
| `userVoteBalances` | The votes someone **gave and got** in a period, side by side ("Jinks adott és kapott szavazatai az elmúlt héten", "Jinks szavazatmérlege ma", "Kikkel szavaznak egymásra Jinks-szel?") | [`GET /api/votes/user-vote-balance`](#get-apivotesuser-vote-balance) |

"Mit upvote-olt Jinks?" and the undirected "Jinks upvote-jai" stay `userVotes` (the votes Jinks cast).

```ts
export type ChatResponse = {
   // …existing fields…
   /** Empty array when the answer is not about received votes; never null. */
   userVotesReceived: UserVotesReceivedBlock[];
   /** Empty array when the answer is not about a vote balance; never null. */
   userVoteBalances: UserVoteBalanceBlock[];
};

/** Parameters of `GET /api/votes/user-votes-received`. Same fields as `UserVotesBlock`. */
export type UserVotesReceivedBlock = {
   /** Disqus user ID of the author whose comments received the votes. */
   userId: string;
   vote: 'all' | 'up' | 'down';
   from: string;
   to: string;
   lastHours: number | null;
   limit: number;
};

/** Parameters of `GET /api/votes/user-vote-balance`. No `limit`: the balance lists no comments. */
export type UserVoteBalanceBlock = {
   userId: string;
   vote: 'all' | 'up' | 'down';
   from: string;
   to: string;
   lastHours: number | null;
};
```

Load them with the block's `from` and `to` (not `lastHours`), as with `userVotes`. There is one block per user and
`vote` of each kind.

## `GET /api/votes/user-votes-received`

Same query parameters, defaults and `400` rules as [`GET /api/votes/user-votes`](#get-apivotesuser-votes); `userId`
is the author.

```ts
export type UserVotesReceived = {
   userId: string;
   from: string;
   to: string;
   vote: 'all' | 'up' | 'down';

   /** Upvotes the user's comments received. `0` when vote is `down`. */
   upvotes: number;
   /** Downvotes the user's comments received. `0` when vote is `up`. */
   downvotes: number;
   /** The user's comments in the window with at least one counted vote. */
   commentCount: number;
   /** Different users who voted (also those not in `voters`). */
   voterCount: number;

   /** The users who voted on the user most (upvotes + downvotes, then upvotes), at most 20. Names: load the users. */
   voters: { voterUserId: string; upvotes: number; downvotes: number }[];
   /** Received votes per forum, most first. Same shape as in `UserVotes`. */
   forums: VotedForum[];
   /** The threads with the most received votes, at most 10. */
   threads: VotedThread[];

   bucketHours: 1 | 24;
   /** Received votes per bucket of the user's comment post time, oldest first, contiguous. */
   timeline: VoteBucket[];

   /** The user's voted comments, newest first, at most `limit`, with the votes each received (by the filter). */
   comments: { upvotes: number; downvotes: number; comment: Comment }[];
   commentsTruncated: boolean;
};
```

- `upvotes + downvotes` is the number of votes (not comments); `forums`, `threads`, `timeline` and `comments` count
  votes too. Each voter counts once per comment.
- The query is cheap: it seeks the user's comments of the window on the per-author index, so unlike `user-votes` a
  31-day window is fast.
- Suggested UI: like `userVotes`, with "Kapott upvote-ok / downvote-ok" in the header, a **top voters** bar list
  instead of top authors (a click opens `/cadre-sheet/{voterUserId}`), and each comment with its ▲ / ▼ counts.

## `GET /api/votes/user-vote-balance`

Same query parameters as `user-votes`, without `limit`.

```ts
export type UserVoteBalance = {
   userId: string;
   from: string;
   to: string;
   vote: 'all' | 'up' | 'down';

   /** Votes the user cast. `userCount` = different authors voted on. */
   given: { upvotes: number; downvotes: number; userCount: number };
   /** Votes the user's comments received. `userCount` = different voters. */
   received: { upvotes: number; downvotes: number; userCount: number };

   /** Different users votes were exchanged with, in either direction. */
   partnerCount: number;
   /** The users the most votes were exchanged with (given + received), at most 20. */
   partners: {
      userId: string;
      /** The user → this partner's comments. */
      givenUpvotes: number;
      givenDownvotes: number;
      /** This partner → the user's comments. */
      receivedUpvotes: number;
      receivedDownvotes: number;
   }[];

   bucketHours: 1 | 24;
   /** Both directions per bucket of comment post time, oldest first, contiguous. */
   timeline: { start: string; givenUpvotes: number; givenDownvotes: number; receivedUpvotes: number; receivedDownvotes: number }[];
};
```

- Given votes are bucketed by the post time of the comment voted on, received votes by the post time of the user's
  own comment.
- It runs both queries (the `user-votes` scan and the `user-votes-received` seek) at the same time, so it takes about
  as long as `user-votes`. Show a loading state.
- Suggested UI: two columns *Adott* / *Kapott* with ▲ / ▼ tiles, a mirrored timeline (given above the axis,
  received below), and a partner table with a diverging bar per row (given left, received right). A click opens
  `/cadre-sheet/{userId}`.

## How it works (for reference)

- `user-votes-received`: one aggregation on `comments-all` matches the user's comments posted in the window that have
  at least one vote of the requested direction, on the `{ comment.author.userId, comment.time, comment.disqusId }`
  index, newest first, and projects the voter IDs plus comment ID, time, forum and thread. The cursor is reduced batch
  by batch, as for `user-votes`.
- `user-vote-balance`: the `user-votes` cursor and the `user-votes-received` cursor, reduced at the same time into the
  two halves of one balance, then merged per partner.
- In the chat, the MCP tools are `get_user_votes_received` and `get_user_vote_balance`. Without `process` the chat
  builds the block from Claude's arguments and touches neither the MCP server nor the database.
