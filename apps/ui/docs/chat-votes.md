# Chat vote cards

The chat (`POST /api/chat`) can answer three kinds of questions about votes. Each answer carries a block with **parameters only**. The chat loads no data, and the UI loads it itself:

| Block (`ChatResponse` field) | Question | Endpoint | Card |
| --- | --- | --- | --- |
| `userVotes` | What a user upvoted / downvoted ("Mit upvote-olt Jinks az elmúlt 5 órában?") | `GET /api/votes/user-votes` | `regor-chat-user-votes` |
| `userVotesReceived` | Votes a user's comments got, and from whom ("Kik downvote-olták Jinks-et?") | `GET /api/votes/user-votes-received` | `regor-chat-user-votes-received` |
| `userVoteBalances` | Votes given and got, side by side ("Jinks szavazatmérlege ma") | `GET /api/votes/user-vote-balance` | `regor-chat-user-vote-balance` |

Every list is `[]` when the answer is not about that topic, never `null`. There is one block per user and `vote`, so a question about two users gets two cards. By default Claude does not see the numbers: the answer `text` is one sentence with no numbers. The cards look the same either way.

## Blocks

```ts
/** `UserVotesBlock` and `UserVotesReceivedBlock` (types/chat.type.ts). */
type UserVotesBlock = {
   userId: string;             // the voter (userVotes) or the author (userVotesReceived)
   vote: 'all' | 'up' | 'down';
   from: string;               // window start, inclusive, ISO 8601, fixed when the answer was written
   to: string;                 // window end, exclusive
   lastHours: number | null;   // the hours the user asked for, for the label; null for a fixed period
   limit: number;              // comments to list, 0-200, 50 by default
};
/** No `limit`: the balance lists no comments. */
type UserVoteBalanceBlock = Omit<UserVotesBlock, 'limit'>;
```

**Load with `from`/`to`, not `lastHours`.** A conversation reopened later (`GET /api/chat/conversations/{id}`) then shows the same period as when it was answered. `lastHours` is used for the title ("elmúlt 5 óra") and by **Frissítés**, which reloads with `lastHours={lastHours}` to get the window ending now.

## Endpoints

All three take the same query parameters (`user-vote-balance` has no `limit`):

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `userId` | string | (required) | Disqus user ID. |
| `vote` | string | `all` | `all`, `up` or `down`. |
| `from` | string | | Window start (inclusive), ISO 8601. Values without an offset are read as UTC. |
| `to` | string | now | Window end (exclusive). Needs `from`. |
| `lastHours` | number | `24` | Look back this many hours from now. Use either `lastHours` or `from`/`to`, not both. |
| `limit` | int | `50` | Comments to return, 0-200. The statistics always count every vote. |

The window is at most 31 days. `400 Bad Request` (plain-text reason, which the card shows inline) for a missing `userId`, an invalid `vote`, both `lastHours` and `from`/`to`, `from` not before `to`, or a window over 31 days.

The response types (`UserVotes`, `UserVotesReceived`, `UserVoteBalance` and their parts) are in `types/vote.type.ts`. The HTTP calls are `VoteService.getUserVotes`, `getUserVotesReceived` and `getUserVoteBalance`. These leave errors to the caller, so no toast is shown.

Rules the UI relies on:

- **The window is the comments' post time.** Votes have no time of their own. A vote cast today on a comment from last week is not counted. Every card shows this as a hint: *"A kommentek írási ideje alapján"*.
- Votes are the current state. A removed vote is not counted, and a switched vote counts in its new direction.
- `upvotes + downvotes`, `forums` and `timeline` always add up to the totals. `authors` / `voters` / `partners` (at most 20) and `threads` (at most 10) can be cut off. The cards show "+ N további" from `authorCount` / `voterCount` / `partnerCount`.
- **Never compute statistics from `comments`.** It can be shorter than the totals, either because `commentsTruncated` is set or because a comment is no longer in the archive.
- `userVotes` counts comments: each comment has at most one vote from the user. `userVotesReceived` counts votes: each voter counts once per comment.
- An unknown user, or one with no votes, gets zeros and empty lists. The card shows the empty state *"Nincs szavazat ebben az időszakban"*, not an error.
- `bucketHours` is `1` for windows up to 48 hours, otherwise `24` (whole UTC days). The timeline is contiguous, with zero buckets included. Bucket starts are UTC, and the chart shows them in the viewer's time zone.
- In the balance, given votes are bucketed by the post time of the comment voted on, and received votes by the post time of the user's own comment.
- Speed: `user-votes` scans every comment of the window, so 31 days takes noticeably longer than 5 hours. `user-votes-received` uses the per-author index and stays fast. `user-vote-balance` runs both at once, so it takes about as long as `user-votes`. Every card shows a shimmer while it loads.

## Components

The three cards share one base and one set of parts, and are drawn in the shared source block frame (`regor-chat-block`, see *Source blocks* below). A card only says which endpoint to call and how to map the response into the shared parts.

| Piece | Location | Role |
| --- | --- | --- |
| `ChatVoteCard<B, D>` | `components/chat/blocks/votes/chat-vote-card.ts` | Abstract base directive on `ChatBlockBase`: `block` / `ctx`, lazy loading (`rxResource`, nothing loads until the card is first opened, or loaded by hand in a restored answer), Frissítés (`lastHours` window), "Több" (`limit` 200), the `400` reason, period / range labels, forum names. Subclasses implement `load(block, window, limit)`. |
| `regor-chat-vote-bars` | `chat-vote-bars.component.ts` | Horizontal up/down bar list of `VoteBarRow`s: users (button → cadre sheet) or forums. On phones the bar moves under the name. `columns` flows a long list that stands alone into 2-3 columns. |
| `regor-chat-vote-threads` | `chat-vote-threads.component.ts` | Threads: title → `/thread-view`, counts, ↗ to `threadLink`. |
| `regor-chat-vote-comments` | `chat-vote-comments.component.*` | Comments with `regor-compact-comment`, newest first, with a coloured left edge. `mode: 'given'` shows "▲ Upvote / ▼ Downvote", and `'received'` shows the ▲ / ▼ counts of each comment. With `vote: 'all'` it adds a client-side Mind / ▲ / ▼ filter. It shows 5 comments, then "még N". When the list is cut, it ends with "Az utolsó N látható az összesen T-ből" and a **Több** button. |
| `regor-chat-vote-timeline` | `chat-vote-timeline.component.ts` | Highcharts columns from `VoteTimelineSeries[]`, each above or below the axis. `bucketSeries()` builds the series for userVotes / received (▲ above, ▼ below), and `balanceSeries()` for the balance (given above, received below in softer tones). |
| `regor-chat-voter` | `components/chat/shared/chat-voter.component.ts` | Picture + name: custom name, then the first of `otherNames`, then the Disqus name, then the block's fallback. |
| Styles | `shared/_chat-block.scss` (tokens + mixins, forwarded by `_chat-vote.scss`), `chat-vote-card.scss` (tiles, faces, layout and the condensed view; shared by all three cards) | The frame sets `--cuv-up` / `--cuv-down` / `--cuv-line` (`block-tokens`) and the `cuv` container. The parts inherit them and query `cuv` for the wide layouts. |
| View-model types | `VoteBarRow`, `VoteCommentItem`, `VoteTimelineSeries` in `types/vote.type.ts` | |

`ChatEntitiesComponent` lists the cards first under **Források**: userVotes, then received, then balance. Their fold keys are `votes-{i}`, `votes-received-{i}` and `vote-balance-{i}`, and are stored with the message like the other parts. Tool progress labels: `get_user_votes_received` → *Kapott szavazatok összegyűjtése*, `get_user_vote_balance` → *Szavazatmérleg készítése*.

### Card layouts

- **userVotes**: ▲ / ▼ tiles (the one the filter excludes is hidden), an up/down ratio meter, the faces of the authors voted on most with `authorCount`, the timeline, *Akikre szavazott*, *Fórumok* (only with more than one forum), *Thread-ek* and the voted comments.
- **userVotesReceived**: the same layout, with "Kapott …" tiles, `voterCount` / `commentCount` next to the faces, *Akik szavaztak rá* instead of the authors, and ▲ / ▼ counts on each comment. The cut-list footer counts `commentCount`.
- **userVoteBalances**: two columns, *Adott* (`userCount` = authors) and *Kapott* (`userCount` = voters), with tiles and a ratio meter each. Received tiles are dashed and softer. The timeline is mirrored. *Akikkel szavaztak egymásra* is a diverging bar per partner: given to the left of the centre line, received to the right, both halves on one scale. A screen reader gets the counts as text.

### Responsive behaviour

The cards size themselves with container queries on `cuv`, so they work in the narrow chat column and on a wide screen alike:

| Card width | Layout |
| --- | --- |
| < 30rem (phones) | Everything stacked. Bar rows wrap to name + counts, then the bar. Partner rows show name / bar / counts on three lines. The comment filter spans the row. |
| ≥ 30rem | Balance tiles side by side within each column. |
| ≥ 34rem | Partner rows on one line: name, given counts, diverging bar, received counts. |
| ≥ 46rem | Totals beside the timeline. Lists in 2 columns. Comments flow into 2 columns. |
| ≥ 76rem | 3 list columns, 3 comment columns, 2 partner columns. |

Touch screens (`pointer: coarse`) get rows of at least 44px and taller pill buttons. Motion respects `prefers-reduced-motion`.

## Source blocks

Every block under **Források** that loads its own data (the vote cards, last active users / threads, user images, heatmaps, word clouds, the forum's 3D mesh and the comment / regoring searches) is a component drawn in one frame:

| Piece | Location | Role |
| --- | --- | --- |
| `CHAT_SOURCE_BLOCKS` | `components/chat/blocks/chat-source-blocks.ts` | Which answer field becomes which component, in list order, with the key prefix of its saved view state and an optional grid (heatmaps and the 3D view, word clouds). A new kind of block is a component and a line here. |
| `regor-chat-entities` | `components/chat/blocks/chat-entities/` | Renders the blocks with `ngComponentOutlet` (inputs `block` and `ctx`), then the plain users / threads / comments lists. Owns the view state and gives each block a `ChatBlockContext`. |
| `ChatBlockBase<B>` | `components/chat/shared/chat-block/chat-block-base.ts` | The `block` and `ctx` inputs and `enabled` (opened at some point and not waiting for a manual load), which gates every block's loading. |
| `regor-chat-block` | `components/chat/shared/chat-block/` | The frame: badge or icon, kind and subtitle as the fold toggle, the condensed / full switch, Frissítés. The block passes `<ng-template chatBlockFull>` and optionally `<ng-template chatBlockCompact>`; extra header buttons go in `[chatBlockActions]`, a live status in `[chatBlockStatus]`. |

- **Condensed view.** Blocks with a `chatBlockCompact` template get the switch in their header: the vote cards (totals, ratio, faces), last active users (faces and counts), last active threads (the top three), user images (one row of small tiles) and the searches (the first three hits on one line each). They start condensed. Switching tweens the body to the new height and fades the new view in. A block switched to the full view is saved with the message as `full:{key}` among the folded keys.
- **Restored answers.** An answer that comes back from this browser's storage or from the history (`restored`) loads nothing by itself: each block shows *Korábbi válasz* with a **Betöltés** button, and *Mind betöltése* next to *Források* loads every block at once. Answers that stream in now load as before. Manual loads are not saved, so the next reopen waits again.
- **Refresh.** Frissítés bumps the block's `refreshTick`: the frame renders the view again and the block reloads (a vote card's window then ends now).
