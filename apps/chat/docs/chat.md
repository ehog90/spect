# Chat — Claude over the SPECT data

`POST /api/chat` answers a question about SPECT data in natural language. Claude looks the data up with the SPECT
MCP tools. The answer comes back as Markdown text, plus blocks for the users, comments and threads it refers to, in
the same shapes the rest of the API returns, and user picture, cadre sheet, word cloud, heatmap and comment search
blocks when the user asked for one. The UI loads pictures, cadre sheets, word clouds, heatmaps and comment lists
itself from the parameters in the block. The answer can stream token by token as Server-Sent Events, or come back as one JSON response.

The endpoint is served by the `spect-chat` service (port `5040`), not by `spect-api`. See [Routing](#routing).

---

## Request

`POST /api/chat`, `Content-Type: application/json`

| Field            | Type   | Required | Description |
|------------------|--------|----------|-------------|
| `message`        | string | yes      | The user's question. Must not be empty. |
| `conversationId` | string | no       | The `conversationId` from an earlier answer, to ask a follow-up in the same conversation. Omit it to start a new conversation. |
| `editTurnIndex`  | number | no       | Edits an earlier question: the `index` of the turn (see [`GET /api/chat/conversations/{id}`](#get-apichatconversationsconversationid)) whose message `message` replaces. Needs `conversationId`. See [Editing a sent message](#editing-a-sent-message). |
| `command`        | object | no       | A slash command the user picked: `{ prompt: string, arguments?: Record<string, string> }`, an MCP prompt from [`GET /api/chat/prompts`](chat-user-command.md#get-apichatprompts). `message` is then the text as typed (`/user @Paulina`). `/user` is answered without Claude, with a [`userActions`](chat-user-command.md) block. `/last_active_users` and `/last_active_threads` are answered without Claude too, with a [`lastActiveUsers` / `lastActiveThreads`](chat-activity-commands.md) block that the UI loads. `/forum` is answered without Claude, with a [`forumActions`](chat-forum-command.md) block. |

```json
{ "conversationId": "0aa195ff6a184370b1abdbc366cc0f01", "message": "Mit írt ma Kovács Péter?" }
```

The `Accept` header picks the response mode:

| `Accept`            | Response |
|---------------------|----------|
| `text/event-stream` | The answer streams as Server-Sent Events. See [Streaming response](#streaming-response). Use this mode for the chat UI. |
| anything else       | The server waits for the whole answer, then returns one [`ChatResponse`](#chatresponse) as JSON. |

A turn usually takes a few seconds, and can take longer when Claude needs several tool calls.

---

## Streaming response

`200 OK`, content type `text/event-stream`. Every event has an `event:` line and a `data:` line with a JSON payload,
followed by a blank line:

```
event: conversation
data: {"conversationId":"0aa195ff6a184370b1abdbc366cc0f01"}

event: tool
data: {"id":"tooluse_WYiO…","name":"search_users","status":"started"}

event: tool
data: {"id":"tooluse_WYiO…","name":"search_users","status":"succeeded"}

event: text
data: {"delta":"Kovács Péter ma "}

event: text
data: {"delta":"három kommentet írt…"}

event: done
data: {"conversationId":"0aa1…","text":"Kovács Péter ma három kommentet írt…","users":[…],"comments":[…],"threads":[…],"userImages":[…],"cadreSheets":[…],"wordClouds":[…],"heatmaps":[…],"commentSearches":[…],"regoringSearches":[…],"forumActivities":[…],"backfillChoices":[],"disqusBlockChoices":[],"userChoices":[],"userActions":[],"userVotes":[],"userVotesReceived":[],"userVoteBalances":[],"lastActiveUsers":[],"lastActiveThreads":[],"forumActions":[],"stopReason":"end_turn","summary":"Kovács Péter mai kommentjei"}

```

| Event          | Payload | When |
|----------------|---------|------|
| `conversation` | `{ conversationId: string }` | Always first. Store this ID and send it with the next message. |
| `tool`         | `{ id: string, name: string, status: "started" \| "succeeded" \| "failed" }` | Each time Claude runs a tool. A tool sends `started`, then `succeeded` or `failed`, matched by `id`. Several tools can run at the same time. Use these events to show progress, for example "Searching users…". A failed tool does not fail the answer: Claude sees the error and carries on. |
| `text`         | `{ delta: string }` | A piece of the answer. Append the deltas in order to build the Markdown text. Only the answer is sent: Claude's progress notes before tool calls ("Megkeresem a felhasználót…") never are. So the first `text` event arrives once Claude has started the answer itself: a short answer (up to 400 characters) arrives in one event at the end, a longer one streams from then on. Show the `tool` events as progress until then. |
| `done`         | [`ChatResponse`](#chatresponse) | Last event of a successful answer. Its `text` is the full answer, the same as all deltas joined, so you can replace the streamed text with it. |
| `error`        | `{ message: string }` | Last event when the turn failed. `message` can be shown to the user. Nothing from this turn is kept, so the user can send the same message again. |

The server closes the connection after `done` or `error`. If the connection closes without either of them, treat it
as an error.

The stream uses `POST`, so the browser's `EventSource` (GET only) and `ServerSentEventsService` cannot read it.
Read it with `fetch`, as in the [example](#angular-example).

To cancel a running answer, abort the `fetch`. The server stops working on it and keeps nothing from that turn.

### Tool names

The names that can appear in `tool` events, their suggested progress labels and the special cases are listed in
[`chat-tool-events.md`](chat-tool-events.md).

---

## JSON response

Without `Accept: text/event-stream`, the response is `200 OK` with one [`ChatResponse`](#chatresponse). It is the
same object as the payload of the `done` event.

---

## `ChatResponse`

```ts
import { Comment } from '@app/types/comment.type';
import { Thread } from '@app/types/thread.type';
import { User } from '@app/types/user.type';

export type ChatResponse = {
   conversationId: string;
   /** The answer as Markdown. */
   text: string;
   /** Users the answer is about, most relevant first. */
   users: User[];
   /** Comments the answer is about, most relevant first. */
   comments: Comment[];
   /** Threads the answer is about, most relevant first. */
   threads: Thread[];
   /** User pictures the user asked for. Load and show each list, the chat does not load them. */
   userImages: UserImagesBlock[];
   /** Cadre sheets the user asked for. Open or embed the cadre sheet of each user. */
   cadreSheets: CadreSheetBlock[];
   /** Word clouds the user asked for. Build and show each one, the chat does not compute them. */
   wordClouds: WordCloudBlock[];
   /** Sliding-window word clouds the user asked for. Load and show each one, the chat does not compute them. */
   slidingWordClouds: SlidingWordCloudBlock[];
   /** Activity heatmaps the user asked for. Load and show each one, the chat does not load them. */
   heatmaps: HeatmapBlock[];
   /** Comment lists and searches the user asked for. Run each search and show the comments, the chat does not load them. */
   commentSearches: CommentSearchBlock[];
   regoringSearches: RegoringSearchBlock[];
   /** Forum activity graphs the user asked to draw. Load and draw each one, the chat does not load them. */
   forumActivities: ForumActivityBlock[];
   /** At most one: the user asked for a backfill without saying which. Ask them, then send the answer. */
   backfillChoices: BackfillChoiceBlock[];
   /** At most one: the user asked to block a user on Disqus without saying the type. Ask them, then send the answer. */
   disqusBlockChoices: DisqusBlockChoiceBlock[];
   /** The name in the question matched several users. Show the candidates and send the chosen one's `reply`; see `chat-user-choice.md`. */
   userChoices: UserChoiceBlock[];
   /** The answer to `/user`: the picked user and the actions to offer. At most one. See `chat-user-command.md`. */
   userActions: UserActionsBlock[];
   /** What a user upvoted / downvoted in a period. Load each from `GET /api/votes/user-votes`; see `chat-user-votes.md`. */
   userVotes: UserVotesBlock[];
   /** The votes a user's comments received, and from whom. Load each from `GET /api/votes/user-votes-received`; see `chat-user-votes.md`. */
   userVotesReceived: UserVotesReceivedBlock[];
   /** A user's given and received votes side by side. Load each from `GET /api/votes/user-vote-balance`; see `chat-user-votes.md`. */
   userVoteBalances: UserVoteBalanceBlock[];
   /** The answer to `/last_active_users`. Load it from `GET /api/users/recent-user-activity`; see `chat-activity-commands.md`. */
   lastActiveUsers: LastActiveUsersBlock[];
   /** The answer to `/last_active_threads`. Load it from `GET /api/threads`; see `chat-activity-commands.md`. */
   lastActiveThreads: LastActiveThreadsBlock[];
   /** The answer to `/forum`: the picked forum and the actions to offer. At most one. See `chat-forum-command.md`. */
   forumActions: ForumActionsBlock[];
   /** At most one: places to draw on a map, with coordinates. See `chat-map.md`. */
   maps: MapBlock[];
   /** At most one: the IDs of the comments that name the places of `maps`. Load them with `POST /api/comments/by-ids`; the answer's `comments` never carries them. See `chat-map.md`. Older turns lack the field: read it with `?? []`. */
   mapComments: MapCommentsBlock[];
   /** Why the answer ended. See the table below. */
   stopReason: 'end_turn' | 'max_tokens' | 'refusal' | 'tool_use' | string | null;
   /** Short summary of the conversation's first prompt, the title it is listed under. Same in every answer of the conversation. */
   summary: string | null;
};

/** Query of `GET /api/media/by-user/{userId}`: a user's last `limit` pictures. */
export type UserImagesBlock = {
   /** Disqus user ID. */
   userId: string;
   /** How many of the last pictures (1-200). 12 when the user named no number. */
   limit: number;
   /** The `imageKind` query parameter. */
   imageKind: 'ALL' | 'STATIC' | 'ANIMATED';
   /** The `forumId` query parameter. `null` for all forums (send `ALL` or leave it out). */
   forumId: string | null;
};

export type CadreSheetBlock = {
   /** Disqus user ID, as in the `/cadre-sheet/:userId` route. */
   userId: string;
};

/** Parameters of `GET /api/comments/by-user/{userId}/word-cloud`. */
export type WordCloudBlock = {
   /** Disqus user ID. */
   userId: string;
   /** Look-back window in days (1-365). `null` when the user named no period: use the UI's default. */
   days: number | null;
   /** Merge inflected Hungarian word forms. `true` unless the user asked for exact word forms. */
   hungarianStem: boolean;
};

/**
 * Parameters of `GET /api/comments/by-user/{userId}/word-cloud/sliding`: the cloud of the last `days` days, which the
 * user can slide back in time. See `comments-word-cloud-sliding.md`.
 */
export type SlidingWordCloudBlock = {
   /** Disqus user ID. */
   userId: string;
   /** Window length in days (1-365). `null` when the user named none: use the UI's default (5). */
   days: number | null;
   /** How far back the window may slide (`maxOffsetDays`). `null`: the most the API allows (365 - days). */
   maxOffsetDays: number | null;
   /** Merge inflected Hungarian word forms. `true` unless the user asked for exact word forms. */
   hungarianStem: boolean;
};

/** A heatmap of one user, or the merged heatmap of every user with a label. Exactly one field is set. */
export type HeatmapBlock =
   | { userId: string; label: null }
   | { userId: null; label: string };

/**
 * Parameters of `GET /api/comments/search-v2-sse`: a comment search, newest first. "Last comments" of a user or a
 * forum are a search by author or forum only. All criteria may be empty: then the block asks for the newest
 * comments of all forums ("Mutasd a legutóbbi kommenteket").
 * See `comments-search-sse.md`.
 */
export type CommentSearchBlock = {
   /**
    * The normalised text condition, sent as the `query` parameter (`JSON.stringify(query)`). `null` when listing by
    * author and/or forum only. See "Text query object" in `comments-search-sse.md`.
    */
   query: CommentTextQuery | null;
   /** Disqus user IDs of the authors (`userIds`). Empty for any author. */
   userIds: string[];
   /** Disqus forum IDs (`forumIds`). Empty for all forums. */
   forumIds: string[];
   /** Comments per page (`limit`), 1-100. 20 when the user named no number. */
   limit: number;
};

/**
 * The activity graph of a forum: the votes and replies between its users over the last whole days. Load
 * `GET /api/votes/forum-relations?forumId={forumId}&daysBack={days}` (see `votes-forum-relations.md`) and draw it
 * with the existing forum relations graph.
 */
export type ForumActivityBlock = {
   /** Disqus forum ID of an active forum, for example `preshaz-1`. */
   forumId: string;
   /** Whole days back from now, 1-7. 1 when the user named no period. */
   days: number;
};

/**
 * The user asked for a backfill ("Indíts backfillt 12 órára") without saying whether comments or users. Nothing was
 * started: show the options, ask for the hours too when `hours` is `null`, and send the choice as the next message of
 * the same conversation. Claude then starts that backfill.
 */
export type BackfillChoiceBlock = {
   /** The hours the user named (1-8760). `null` when none was named: ask for it as well. */
   hours: number | null;
   /** `comments`: the comment backfill of the broker; `users`: the user data backfill of the user worker. */
   options: ('comments' | 'users')[];
};

/**
 * The user asked to block a user on Disqus without saying the type. Nothing was blocked: show the options and send the
 * choice as the next message of the same conversation. Claude then calls `set_disqus_block`.
 */
export type DisqusBlockChoiceBlock = {
   /** Disqus user ID of the user to block. */
   userId: string;
   /** `SMALL` = 1 day, `MEDIUM` = 1 week, `LARGE` = 1 month, `MEGA` = indefinite. */
   options: ('SMALL' | 'MEDIUM' | 'LARGE' | 'MEGA')[];
};

/**
 * Parameters of `GET /api/comments/search-regorings-sse`, which takes the same parameters as `search-v2-sse` over the
 * regorings (comments that mention the regor keywords). Same fields and rules as `CommentSearchBlock`; all criteria
 * may be empty ("Mutasd a legutóbbi regorozásokat").
 */
export type RegoringSearchBlock = CommentSearchBlock;

/** `contains`: the text appears anywhere in the comment (case-insensitive, also inside a word); not equality. */
export type CommentTextQuery =
   | { contains: string }
   | { not: CommentTextQuery }
   | { and: CommentTextQuery[] }
   | { or: CommentTextQuery[] };
```

- **`text`** is Markdown: headings, lists, bold and tables. Render it as Markdown, and sanitise the HTML, because the
  text can quote comment content. It is in the language of the user's message.
- **`users`, `comments`, `threads`, `userImages`, `cadreSheets`, `wordClouds`, `slidingWordClouds`, `heatmaps`,
  `commentSearches`** are the blocks Claude chose to show next to its answer.
  They use the existing UI types, so render them with the existing components, below or beside the text. The text
  refers to them by name or title and does not repeat their details. Every list can be empty, for example when the
  answer is a count or a general summary; a turn without blocks returns empty arrays, never `null`.
  - `users` are the same objects `GET /api/users/{userId}` returns, without `hourlyStatistics`,
    `activityByForum` and `benchmarkHistory` (those are `null`).
  - `comments` are the same objects `GET /api/comments/{commentId}` returns, including `images` and `votesData`.
  - `threads` match the `Thread` type, with `lastPush` added. `signedLink` and `message` are always `null`.
    `created`, `lastPush` and `commentCount` are empty (default date, `0`) when the thread was only seen as the
    thread of a comment.
  - `userImages` are filled when the user asks for someone's pictures, for example "Mutasd Kovács Péter utolsó 5
    GIF-jét". The chat does not load the pictures: call
    `GET /api/media/by-user/{userId}?limit={limit}&imageKind={imageKind}&forumId={forumId ?? 'ALL'}` (the
    `MediaDataService.getSavedMediaByUserId(userId, imageKind, forumId ?? 'ALL', limit)`) and show the returned
    `Media[]` as the media gallery does. Claude
    does not see the pictures, so the text only says whose pictures are shown. There is at most one block per user.
    Comment pictures are unchanged: they are still in each comment's `images`.
  - `cadreSheets` are filled when the user asks for someone's cadre sheet (káderlap), for example "Mutasd Kovács
    Péter káderlapját". Each block only carries the `userId`: show that user's cadre sheet, for example by opening
    `/cadre-sheet/{userId}` or embedding the cadre sheet component. When a name matches several users, Claude sends
    a `userChoices` block instead. Usually there is one block; show each when there are more.
  - `wordClouds` are filled when the user asks for someone's word cloud (szófelhő), for example "Mutasd Kovács Péter
    szófelhőjét az elmúlt két hétből". The chat does not count the words: load them with
    `GET /api/comments/by-user/{userId}/word-cloud?days={days}&hungarianStem={hungarianStem}`, the call the cadre
    sheet word cloud makes, and render them with the same component. When `days` is `null`, use the component's
    default window. The text only says whose word cloud is shown and for which period, never which words are in it.
    There is at most one block per user.
  - `heatmaps` are filled when the user asks for an activity heatmap (hőtérkép), for example "Mutasd Kovács Péter
    hőtérképét" or "Mutasd a troll címkés felhasználók hőtérképét". The chat does not load the data. With `userId`,
    load `GET /api/heatmap/user/{userId}` (the `getUserActivityForHeatmap` call of the cadre sheet); with `label`,
    load `GET /api/heatmap/label/{label}` (`getAggregatedHeatmapForLabel`, which returns `404` when no user has the
    label). Send the viewer's `ianaTimeZoneId`, as those calls do, and render it with the existing heatmap component.
    The text only says whose heatmap is shown.
  - `commentSearches` are filled when the user wants to see comments without asking Claude to process them: a
    user's last comments ("Mutasd Kovács Péter utolsó 10 kommentjét"), a forum's last comments, a user's comments in
    a forum, or comments that do or do not contain texts, with any AND / OR / NOT combination ("Keress kommenteket,
    amikben benne van az adó, de a nyugdíj nem", "Keresd meg Jinks 5 utolsó autistázó kommentjét"). For a topic,
    Claude expands it into stems and synonyms in an `or`. The chat does not load the comments: open
    `GET /api/comments/search-v2-sse` with `query` (`JSON.stringify(block.query)`, left out when `null`), `userIds`
    and `forumIds` repeated per value and `limit`, and show the stream with the comment components; page further
    with `before`. The query is already normalised and its texts are plain text, so send it as it is. Show it in the
    comment search UI too (textbox or query builder, see the changelog of `2026-11-28-6`), so the user can change it.
  - `forumActivities` are filled when the user asks to draw or visualise a forum's activity ("Rajzold ki a Présház
    aktivitását az elmúlt 3 napra"). Claude finds the forum with `search_forums` and gives `forumId` and `days`
    (whole days, 1-7; 1 when none was named). Load `GET /api/votes/forum-relations?forumId={forumId}&daysBack={days}`
    and draw it with the forum relations graph; the text only says which forum and period is shown.
  - `regoringSearches` are the same for regorozások ("Mutasd a legutóbbi regorozásokat", "Mutasd Jinks regorozásait",
    "Keress regorozásokat, amikben szerepel az adó"): open `GET /api/comments/search-regorings-sse` with the block's
    `query`, `userIds`, `forumIds` and `limit`, exactly as for `commentSearches`, and show the stream with the
    comment components. The chat does not load the regorozások.
    The text only says what is shown (whose comments, which forum, which texts), never what the comments say.
  - `backfillChoices` holds one block when the user asks for a backfill without saying which kind ("Indíts
    backfillt", "Backfill 12 órára"). Nothing has been started. Show the two options (for example as buttons:
    Kommentek / Felhasználók), and an hours input when `hours` is `null`. Send the choice as the next message in the
    same conversation, for example `Komment backfill 12 órára` or `Felhasználói backfill 12 órára`; Claude then calls
    `start_comment_backfill` or `start_user_backfill`. When the user names the kind, no block is sent and Claude
    starts that backfill at once. Both tools only start the run; the text says it started, not that it finished.
    The full UI flow is in [`chat-backfill.md`](chat-backfill.md).
  - `disqusBlockChoices` holds one block when the user asks to block a user on Disqus without saying the type
    ("Blokkold Jinks-et"). Nothing has been blocked. Show the four types as buttons and send the choice as the next
    message in the same conversation. When the user names the type, no block is sent and Claude blocks at once.
    The full UI flow is in [`chat-disqus-block.md`](chat-disqus-block.md).
  - `userChoices` hold one block per ambiguous name when a name in the question matched several users and Claude
    cannot tell which one is meant ("Mutasd Jinks káderlapját" with two users called Jinks). Unlike the other
    blocks, it is **hydrated**: each option carries the full `User` (the same object `GET /api/users/{userId}`
    returns), so the UI needs no further requests. Nothing was done for that name: show the candidates and send the
    chosen option's `reply` (`displayName / username`) as the next message. Claude then answers the original
    question for that user. The type and the UI flow are in [`chat-user-choice.md`](chat-user-choice.md).
  - `userActions` hold one block when the request was the `/user` command (`/user @Paulina`). Claude is not called.
    The block is **hydrated** (the full `User`), and it lists the actions for that user: cadre sheet, pictures,
    heatmap, word clouds, last comments and regorings, votes, and Disqus block. Show them as buttons, and send the
    chosen action's `message` as the next message. The commands, the `@` mention search and the UI flow are in
    [`chat-user-command.md`](chat-user-command.md).
  - `userVotes` are filled when the user asks what someone upvoted or downvoted in a period ("Mit upvote-olt Jinks
    az elmúlt 5 órában?", "Kiket downvote-olt Jinks az elmúlt 3 napban?"). The block holds only the parameters
    (`userId`, `vote`, `from`, `to`, `lastHours`, `limit`). The chat does not load the votes: load
    `GET /api/votes/user-votes` with them and show the statistics and the voted comments. By default Claude does not
    see the votes, and the text only says what is shown, without numbers. Claude reads the statistics only when the
    user asks it to analyse them or answer from the numbers. The type, the endpoint and the UI are in
    [`chat-user-votes.md`](chat-user-votes.md).
  - `userVotesReceived` are filled when the user asks how many upvotes or downvotes someone got and from whom
    ("Hány upvote-ot kapott Jinks ma?", "Kik downvote-olták Jinks-et?"); `userVoteBalances` when they ask for the
    votes someone gave and got side by side ("Jinks adott és kapott szavazatai az elmúlt héten"). Both carry only
    the parameters and work like `userVotes`; see [`chat-user-votes.md`](chat-user-votes.md).
  - `lastActiveUsers` / `lastActiveThreads` hold one block when the request was the `/last_active_users` or
    `/last_active_threads` command. Claude is not called. The block holds only the parameters (`forumId`, `count`;
    `hours`, `count`, `search`): load `GET /api/users/recent-user-activity` or `GET /api/threads` with them and show
    the list. See [`chat-activity-commands.md`](chat-activity-commands.md).
  - `forumActions` hold one block when the request was the `/forum` command (`/forum @Présház`). Claude is not
    called. The block is **hydrated** (the watched forum with its colours and icon), and it lists the actions for
    that forum: activity graph (1 or 7 days), last active users, last comments and regorings, newest threads. Show
    them as buttons, and send the chosen action's `message` (with its `command`, when set) as the next message. See
    [`chat-forum-command.md`](chat-forum-command.md).
- **Processing comments only on request.** By default every request for comments ("mutasd", "listázd", "keress")
  returns only a `commentSearches` block, and `comments` stays empty. Claude reads comments itself, and may attach
  them as `comments`, only when the user explicitly asks it to work with their content: summarise, analyse, judge,
  quote, find their context, or answer from them ("Foglald össze Kovács Péter utolsó kommentjeit", "Keresd meg ennek
  a kontextusát", "Miről írt ma Kovács Péter?"). Such a turn has no `commentSearches` block for that search.
- **"Who is …?" questions** ("Kicsoda Mr.Jinks?", "Ki az a Jinks?") return the person's cadre sheet: a
  `cadreSheets` block with their `userId` and the same user in `users`, plus a short introduction in `text` (name,
  label, member since, last seen). Show the cadre sheet as for an explicit cadre sheet request. When the name
  matches several users, Claude sends a `userChoices` block instead.
- **`stopReason`**:

  | Value        | Meaning |
  |--------------|---------|
  | `end_turn`   | Normal, complete answer. |
  | `max_tokens` | The answer hit the output limit and may be cut off. Show it, and optionally a "the answer was cut off" hint. |
  | `refusal`    | Claude declined the request. `text` holds a short explanation. |
  | `tool_use`   | The question needed too many tool calls. `text` asks the user to narrow it down. Nothing from this turn is kept. |

---

## Conversations

- A conversation is identified by `conversationId`. Send it with every follow-up so Claude remembers the earlier
  questions and answers, for example "and in the last week?".
- **Always use the `conversationId` from the latest response.** If the server does not know the ID you send (for
  example the conversation was deleted), it starts a new conversation and returns a new ID, without an error. The
  answer then has no memory of the earlier messages.
- Conversations are stored on the server (MongoDB) after every answer, so they survive restarts and can be listed,
  reloaded and continued later. Nothing is stored for a turn that failed (an `error` event).
- After the first prompt the server writes a short `summary` (a title in the language of the prompt, at most 120
  characters), returned in every answer and in the conversation list. If it cannot be written, the start of the first
  prompt is used.
- One conversation runs one turn at a time. A second message sent while an answer is still streaming waits until the
  first one finishes. Disable the send button while an answer is running.
- To start over, drop the `conversationId`.
- There is no authentication: every client sees every conversation.

### Editing a sent message

The user can edit a question they already sent, as in Gemini: the edited question replaces the old one, and **the old
answer and every later question and answer are deleted**. Claude then answers the edited question from the history
before it.

Send the same `POST /api/chat` with the `conversationId` and `editTurnIndex`, the `index` of the turn being edited
(the `index` the conversation's `turns` carry; the UI counts turns from `0` itself while it streams, one per message):

```json
{ "conversationId": "0aa195ff6a184370b1abdbc366cc0f01", "editTurnIndex": 1, "message": "Mit írt tegnap Kovács Péter?" }
```

The response is the same as for a new message (`conversation`, `tool`, `text`, `done` events, or one JSON), and its
`conversationId` is unchanged. Its answer is the turn at `editTurnIndex`: it is now the **last** turn of the
conversation.

UI flow:

1. Show an edit button on every sent message (not while an answer is running). Opening it turns the message into a
   text box with *Mégse* / *Küldés*.
2. On *Küldés*, remove from the screen the edited turn's answer and every turn after it, show the new message, and
   stream the answer as for a normal message, with `editTurnIndex` set. Keep the removed turns until `done` arrives.
3. On `done`, the edited conversation is final. On `error` (or when the stream breaks), **nothing was changed on the
   server**: the old turns are still stored, so show the removed turns again and the old message text.
4. Editing a turn also works on the first turn (`0`): the whole conversation is then answered again, and its `summary`
   is written again from the edited message.
5. A turn can be edited when it has an `index` from the stored conversation (a reloaded conversation, or one whose
   answers have all finished). A slash command turn (`command`) can be edited too: send the `command` again with the
   edited `message`, as for a new message; leave it out to turn it into a plain question.

Notes:

- The cut is permanent once the new answer is done: the deleted turns cannot be brought back.
- Editing only the last turn is the common case ("Regenerate with a different question"); the same call is used.
- Send `editTurnIndex` only with a `conversationId`. Editing a turn that does not exist (an index below `0` or past the
  last turn, or an unknown conversation) fails with `400 Bad Request` in JSON mode, or an `error` event when
  streaming, and changes nothing.
- A message sent while the previous answer is still running waits for it (see above), so an edit does too.

### `GET /api/chat/conversations`

Stored conversations, most recently used first.

| Query    | Default | Description |
|----------|---------|-------------|
| `limit`  | 50      | 1-200. |
| `before` | —       | ISO date. Only conversations last used before it: pass the `lastUsedAt` of the last one shown to get the next page. |

```ts
export type ConversationSummary = {
   id: string;
   /** null only while the first answer is running. */
   summary: string | null;
   createdAt: string;   // ISO date
   lastUsedAt: string;  // ISO date, when the last question was asked
   /** Questions asked so far. */
   turnCount: number;
   model: string | null;
};
```

### `GET /api/chat/conversations/{conversationId}`

One conversation with its turns, to show it again. `404 Not Found` when the ID is unknown. To continue it, send the
next message with this `conversationId`.

```ts
export type Conversation = {
   conversation: ConversationSummary;
   /** In order, oldest first. */
   turns: {
      index: number;
      createdAt: string;      // ISO date, when the question was asked
      message: string;        // the user's question
      response: ChatResponse; // the answer, as it was returned then
   }[];
};
```

Users, comments and threads in `response` are as they were when the answer was given.

### `DELETE /api/chat/conversations/{conversationId}`

Deletes a conversation and all its turns. Returns `204 No Content`, or `404 Not Found` when the ID is unknown.
`DELETE /api/chat/{conversationId}` does the same and is kept for existing clients.

---

## Errors

| Status | When | Body |
|--------|------|------|
| `400 Bad Request` | `message` is missing or empty. | `{ "error": "message must not be empty." }` |
| `400 Bad Request` | JSON mode only: `editTurnIndex` is set, but the conversation has no such turn. | `{ "error": "There is no turn 5 in this conversation to edit." }` |
| `502 Bad Gateway` | JSON mode only: Claude, the MCP server or the Spect API failed. | `{ "error": "<message for the user>" }` |

In streaming mode, failures after the stream has started arrive as an `error` event, with status `200`. Possible
messages:

- "Claude is rate limited right now. Try again in a minute."
- "Claude is temporarily unavailable. Try again shortly."
- "The Claude API rejected the request: …"
- "A backend service (Claude API, MCP server or Spect API) could not be reached."
- "The conversation store (MongoDB) could not be reached."
- "There is no turn N in this conversation to edit." (`editTurnIndex` points to a turn that does not exist)
- "The command could not be run: …" (a `command` whose prompt is unknown or got a bad argument)

---

## Angular example

A service that streams one turn as an `Observable` of events:

```ts
import { Injectable, NgZone, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ChatResponse } from '@app/types/chat.type';

export type ChatEvent =
   | { type: 'conversation'; conversationId: string }
   | { type: 'tool'; id: string; name: string; status: 'started' | 'succeeded' | 'failed' }
   | { type: 'text'; delta: string }
   | { type: 'done'; response: ChatResponse };

@Injectable({ providedIn: 'root' })
export class ChatService {
   private zone = inject(NgZone);

   /** Sends one message and streams the answer. Unsubscribing cancels the answer. */
   public send(message: string, conversationId: string | null): Observable<ChatEvent> {
      return new Observable<ChatEvent>((observer) => {
         const abort = new AbortController();
         let finished = false;

         const emit = (name: string, data: any) => {
            this.zone.run(() => {
               switch (name) {
                  case 'conversation':
                     observer.next({ type: 'conversation', conversationId: data.conversationId });
                     break;
                  case 'tool':
                     observer.next({ type: 'tool', ...data });
                     break;
                  case 'text':
                     observer.next({ type: 'text', delta: data.delta });
                     break;
                  case 'done':
                     finished = true;
                     observer.next({ type: 'done', response: data });
                     observer.complete();
                     break;
                  case 'error':
                     finished = true;
                     observer.error(new Error(data.message));
                     break;
               }
            });
         };

         (async () => {
            const res = await fetch('/api/chat', {
               method: 'POST',
               headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
               body: JSON.stringify({ message, conversationId }),
               signal: abort.signal,
            });
            if (!res.ok) {
               const body = await res.json().catch(() => null);
               throw new Error(body?.error ?? `Chat request failed: ${res.status}`);
            }

            const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
            let buffer = '';
            for (;;) {
               const { value, done } = await reader.read();
               if (done) break;
               buffer += value;
               let end: number;
               while ((end = buffer.indexOf('\n\n')) !== -1) {
                  const block = buffer.slice(0, end);
                  buffer = buffer.slice(end + 2);
                  let name = 'message';
                  let data = '';
                  for (const line of block.split('\n')) {
                     if (line.startsWith('event: ')) name = line.slice(7);
                     else if (line.startsWith('data: ')) data += line.slice(6);
                  }
                  if (data) emit(name, JSON.parse(data));
               }
            }
            if (!finished) throw new Error('The chat stream ended unexpectedly.');
         })().catch((error) => {
            if (!abort.signal.aborted) this.zone.run(() => observer.error(error));
         });

         return () => abort.abort();
      });
   }
}
```

Using it in a component:

```ts
let conversationId: string | null = null;
let answer = '';

this.chat.send(question, conversationId).subscribe({
   next: (event) => {
      switch (event.type) {
         case 'conversation':
            conversationId = event.conversationId;
            break;
         case 'tool':
            // show or hide a progress label, see "Tool names"
            break;
         case 'text':
            answer += event.delta;
            break;
         case 'done':
            answer = event.response.text;
            // render event.response.users / comments / threads as cards
            for (const images of event.response.userImages) {
               // for example: GET /api/media/by-user/{images.userId}?limit=…&imageKind=…, shown as a picture grid
            }
            for (const sheet of event.response.cadreSheets) {
               // for example: this.router.navigate(['/cadre-sheet', sheet.userId]), or show a "Open cadre sheet" button
            }
            for (const cloud of event.response.wordClouds) {
               // for example: getWordCloudByUser(cloud.userId, cloud.days ?? defaultDays, cloud.hungarianStem)
            }
            for (const heatmap of event.response.heatmaps) {
               // heatmap.userId ? getUserActivityForHeatmap(heatmap.userId) : getAggregatedHeatmapForLabel(heatmap.label!)
            }
            break;
      }
   },
   error: (error) => {
      // show error.message; the user can send the same message again
   },
});
```

---

## Routing

`spect-chat` is a separate service, so `/api/chat` must be routed to it **before** the general `/api/*` route,
which goes to `spect-api`:

- **Caddy** (`spect-ui/Caddyfile`), above the `@api` block:

  ```
  @chat path /api/chat /api/chat/*
  handle @chat {
      reverse_proxy spect-chat:5040 {
          flush_interval -1
      }
  }
  ```

  `flush_interval -1` is required, or the answer arrives in one piece at the end instead of streaming.

- **Dev proxy** (`spect-ui/proxy.conf.json`), above the `"/api"` entry:

  ```json
  "/api/chat": {
     "target": "http://localhost:5040",
     "secure": false
  },
  ```

To run the chat locally, start the MCP server (`pnpm --filter spect-mcp start:dev`, port `5030`) and the chat
(`pnpm --filter spect-chat start:dev`, port `5040`). The Spect API is also needed for the user and comment cards.
