# Chat — a user's votes (`userVotes`)

Users can ask the chat ([`POST /api/chat`](chat.md)) what someone upvoted or downvoted in a period:

- "Mit upvote-olt Jinks az elmúlt 5 órában?"
- "Kiket downvote-olt Jinks az elmúlt 3 napban?"
- "Hogyan szavazott ma Jinks?"
- "Fókaúr elmúlt 12 órányi upvote-ja", "Mutasd Jinks mai dánvótjait" (ápvót = upvote, dánvót = downvote)

Claude finds the user, then calls the MCP tool `get_user_votes`. Its result comes to the UI as a `userVotes` block in
the answer (and in the `done` event). The UI shows the **statistics** and the **voted comments** from the block.

By default Claude does not see the data, to save tokens. Like comment and regoring searches, Claude only hands the
block to the client, and the `text` is one sentence about what is shown ("Fókaúr elmúlt 12 órájának upvote-jai
láthatók."). It has no numbers. The UI must show the numbers from the block.

Claude reads the statistics only when the user explicitly asks it to work with the votes: to analyse, compare or
explain them, or to answer a question from the numbers ("Hány upvote-ot adott Jinks ma?", "Kiket downvote-olt a
legtöbbször?", "Elemezd Jinks szavazatait"). Then the `text` also answers from the numbers. The block is the same in
both cases. Claude never sees the comments, so the text never describes what they say.

Unlike most blocks, this one carries all its data. **The UI does not have to load anything**: the comments are
already full `Comment` objects, the same shape `GET /api/comments/{commentId}` returns.

## What the window means

Votes in the comment archive have no time of their own. The window is applied to the **post time of the comments**
the user voted on. "The last 5 hours" means "votes on comments posted in the last 5 hours". A vote cast today on a
comment from last week is not counted. When this matters, say it in the UI, for example as a hint under the title:
*"A kommentek írási ideje alapján"*.

Each comment counts once: a user has at most one vote on a comment, up or down. Votes are the current state. A vote
that was removed is not counted, and a vote that was switched counts only as its new direction.

The window is at most 31 days. Claude picks it from the question (5 hours, 3 days = 72 hours, and so on). When the
user names no period, the window is the last 24 hours.

## `UserVotesBlock`

New field of [`ChatResponse`](chat.md#chatresponse):

```ts
import { Comment } from '@app/types/comment.type';

export type ChatResponse = {
   // …existing fields…
   /** Empty array when the answer is not about votes; never null. */
   userVotes: UserVotesBlock[];
};

export type UserVotesBlock = {
   /** Disqus user ID of the voter. */
   userId: string;
   /** Window start (inclusive), ISO 8601 UTC. Applied to the post time of the comments. */
   from: string;
   /** Window end (exclusive), ISO 8601 UTC. */
   to: string;
   /** Which votes were collected: `up` = upvotes only, `down` = downvotes only, `all` = both. */
   vote: 'all' | 'up' | 'down';

   /** Number of comments the user upvoted in the window. `0` when vote is `down`. */
   upvotes: number;
   /** Number of comments the user downvoted in the window. `0` when vote is `up`. */
   downvotes: number;
   /** Number of different authors the user voted on (also those not in `authors`). */
   authorCount: number;

   /** The authors voted on most (upvotes + downvotes, then upvotes), at most 20. */
   authors: VotedAuthor[];
   /** Votes per forum, most votes first. All forums with a vote. */
   forums: VotedForum[];
   /** The threads voted in most, at most 10. */
   threads: VotedThread[];

   /** Hours per timeline bucket: `1` for windows up to 48 hours, otherwise `24` (whole UTC days). */
   bucketHours: 1 | 24;
   /** Votes per bucket of comment post time, oldest first. Contiguous: empty buckets are included with zeros. */
   timeline: VoteBucket[];

   /** The voted comments, newest first: 50 by default, at most 200. */
   comments: UserVoteComment[];
   /** `true` when more comments were voted on than listed. The statistics above still count all of them. */
   commentsTruncated: boolean;
};

export type VotedAuthor = {
   authorUserId: string;
   /** The Disqus display name on the newest voted comment. Prefer the user's own name (see below). */
   authorDisplayName: string | null;
   upvotes: number;
   downvotes: number;
};

export type VotedForum = {
   /** Disqus forum ID, for example `preshaz-1`. */
   forumId: string;
   upvotes: number;
   downvotes: number;
};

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
   /** How the user voted on this comment. */
   vote: 'up' | 'down';
   /** The comment, as `GET /api/comments/{commentId}` returns it (text, author, thread, images, votesData). */
   comment: Comment;
};
```

Rules:

- `upvotes + downvotes` is the number of voted comments in the window. The `upvotes` and `downvotes` of `forums` and
  of `timeline` add up to the same totals. Those of `authors` and `threads` add up to them only when nothing was cut
  off: compare `authors.length` with `authorCount`.
- `comments` can be shorter than `upvotes + downvotes`. That happens when `commentsTruncated` is set, or when the
  API no longer has a comment (it is left out). Never compute statistics from `comments`; use the numbers of the
  block.
- An unknown user, or one with no votes in the window, gets a block with zeros, empty lists and a `timeline` of
  zero buckets. Show an empty state ("Nincs szavazat ebben az időszakban"), not an error.
- There is one block per user and `vote`. Usually an answer has one block. A question about two users ("Hogyan
  szavazott Jinks és Kitler ma?") has two. Show each one separately.
- Author names: `authorDisplayName` is only the Disqus display name. When the UI has the user's own name (custom name,
  then the first of `otherNames`, then the Disqus name), for example from its user cache or `GET /api/users/{id}`,
  show that instead, as everywhere else. When the answer `text` names someone, it already uses that name.

## Example `done` payload

"Mit upvote-olt Jinks az elmúlt 5 órában?"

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
    "from": "2026-11-30T07:30:00+00:00",
    "to": "2026-11-30T12:30:00+00:00",
    "vote": "up",
    "upvotes": 14,
    "downvotes": 0,
    "authorCount": 6,
    "authors": [
      { "authorUserId": "777", "authorDisplayName": "Kitler", "upvotes": 5, "downvotes": 0 },
      { "authorUserId": "888", "authorDisplayName": "Koloska", "upvotes": 3, "downvotes": 0 }
    ],
    "forums": [{ "forumId": "preshaz-1", "upvotes": 14, "downvotes": 0 }],
    "threads": [
      { "threadId": "99001", "threadName": "Reggeli hírek", "threadLink": "https://…", "forumId": "preshaz-1", "upvotes": 9, "downvotes": 0 }
    ],
    "bucketHours": 1,
    "timeline": [
      { "start": "2026-11-30T07:00:00+00:00", "upvotes": 1, "downvotes": 0 },
      { "start": "2026-11-30T08:00:00+00:00", "upvotes": 4, "downvotes": 0 },
      { "start": "2026-11-30T09:00:00+00:00", "upvotes": 0, "downvotes": 0 },
      { "start": "2026-11-30T10:00:00+00:00", "upvotes": 6, "downvotes": 0 },
      { "start": "2026-11-30T11:00:00+00:00", "upvotes": 2, "downvotes": 0 },
      { "start": "2026-11-30T12:00:00+00:00", "upvotes": 1, "downvotes": 0 }
    ],
    "comments": [
      { "vote": "up", "comment": { "forumId": "preshaz-1", "commentBody": { "disqusId": "6100…", "time": "2026-11-30T12:10:00Z", "…": "…" }, "…": "…" } }
    ],
    "commentsTruncated": false
  }],
  "stopReason": "end_turn",
  "summary": "Jinks upvote-jai"
}
```

## Suggested UI

Show the block under the answer text, as one card per block:

1. **Header**: the voter's name (from `userId`), the period (`from` – `to` in the viewer's time zone, or "elmúlt 5
   óra" when `to` is about now) and the filter (`vote`: *Upvote-ok* / *Downvote-ok* / *Szavazatok*). Add the hint
   that the period means the comments' post time.
2. **Totals**: two stat tiles, upvotes (green, ▲) and downvotes (red, ▼). Hide the tile that the filter excludes
   (`vote: 'up'` → no downvote tile). Show the number of authors (`authorCount`) as a third, smaller figure.
3. **Timeline**: a stacked bar chart of `timeline` (up above the axis, down below, or stacked). Use hour labels
   for `bucketHours: 1` and day labels for `24`. Bucket starts are UTC: convert them to the viewer's time zone for the
   labels.
4. **Top authors**: a horizontal bar list of `authors` (name, up and down bars). A click opens the author's cadre
   sheet (`/cadre-sheet/{authorUserId}`). When `authorCount > authors.length`, add "+ N további".
5. **Forums / threads**: compact lists of `forums` (forum name from the watched forums) and `threads` (title linked
   to `threadLink`). Hide the forum list when there is only one forum.
6. **Comments**: the `comments` list with the existing comment component, newest first, each marked with the vote
   (▲ / ▼ badge or a coloured left border). With `vote: 'all'`, offer a filter (Mind / Upvote / Downvote) on the
   client side. When `commentsTruncated` is set, end the list with "Az utolsó {comments.length} szavazott komment
   látható a {upvotes + downvotes}-ból". To see more, the user can ask the chat for a shorter period.

## How it works (for reference)

- MCP `get_user_votes` (parameters: `userId`, `vote` = `all` | `up` | `down`, `lastHours` or `from`/`to`, `limit`
  0-200, default 50, `process`) runs one aggregation on `comments-all`. It matches the comments posted in the window that have the
  user in `votes.up` or `votes.down`, walks the `comment.time` index newest first, and projects each match to a few
  fields: comment ID, time, forum, thread, author, and the direction. No text, no images, no other voters.
- The result is read with a **cursor**, batch by batch, and **reduced** into the counters. Only the counters and the
  first `limit` comment IDs stay in memory, so a long window does not load every voted comment.
- The chat puts the result into the block. Without `process` Claude gets only a one-line confirmation. With
  `process` it gets the statistics, but never the comment list. The chat loads the listed comments from the Spect API
  (`GET /api/comments/{id}`) and puts them into the block.
- `votes.up` / `votes.down` are not indexed, so every comment posted in the window is checked. A 31-day window
  takes noticeably longer than 5 hours. Show the `tool` event (`get_user_votes`) as progress.
