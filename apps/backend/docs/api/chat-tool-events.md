# Chat — tool events

While Claude works on an answer, the streamed chat ([`POST /api/chat`](chat.md) with `Accept: text/event-stream`)
sends one `tool` event each time a tool starts and each time it ends. Use them to show progress ("Looking up
users…") until the answer text arrives. They are not part of the answer: the answer, and the blocks the UI draws,
are in the `done` event.

## Event

```
event: tool
data: {"id":"toolu_016xP5ctjycTHRw11aKJMQPT","name":"search_forums","status":"started"}

event: tool
data: {"id":"toolu_016xP5ctjycTHRw11aKJMQPT","name":"search_forums","status":"succeeded"}
```

Payload, as sent in `data`:

```json
{"id":"toolu_016xP5ctjycTHRw11aKJMQPT","name":"search_forums","status":"succeeded"}
```

```ts
export type ChatToolEvent = {
   /** Identifies one tool call. `started` and `succeeded` / `failed` of the same call have the same id. */
   id: string;
   /** The tool Claude runs, see the table below. */
   name: string;
   status: 'started' | 'succeeded' | 'failed';
};
```

- Every call sends `started`, then `succeeded` or `failed`, matched by `id`.
- Several tools can run at the same time, so their events interleave. Keep the running calls by `id`.
- A `failed` tool does not fail the answer: Claude sees the error and carries on, often with another call (a new
  `id`). A failed turn ends with an `error` event instead.
- The `id` is only for matching the events of one call. Use `name` for the label. Do not use either as content.

## Tool names and labels

| `name` | Suggested label | Notes |
|--------|-----------------|-------|
| `search_users`, `get_user_details`, `get_user_last_names` | Looking up users | |
| `search_forums` | Looking up forums | Finds active forums by name or ID. Used before a `forumActivities` block or a search block with a forum. |
| `get_watched_forums`, `get_watched_forum` | Looking up forums | Also covers forums whose ingestion is paused. |
| `get_recent_user_activity` | Checking activity | |
| `get_comment_count` | Counting comments | |
| `get_comment_parents`, `get_comment_replies`, `get_comment_thread_context` | Reading the discussion | |
| `get_comment_images` | Looking at images | |
| `get_last_threads`, `get_threads_today`, `search_threads`, `get_forum_threads`, `get_thread_comments`, `get_thread_stats` | Looking at threads | |
| `build_comment_search` | Preparing the comment search | See [search tools](#search-tools). |
| `build_regoring_search` | Preparing the regoring search | See [search tools](#search-tools). |
| `get_forum_comments`, `get_forum_last_thread_comments` | Reading the forum | Loads the comments for Claude (only when the user asks to read or analyse them), so it can take a moment. |
| `format_date` | Formatting dates | |
| `geocode_place` | Looking up places | A place the user asks about directly ("Hol van Sal Rei?"). Finds coordinates with Photon, and OpenStreetMap Nominatim as the fallback when Photon fails or finds nothing (at most one request per second); results are cached. Followed by a `maps` block in the `done` event. `failed` when the geocoder is unavailable. |
| `locate_places` | Triangulating places (háromszögelés) | Reads the comments of a forum, finds the places in them (addresses, settlements, monuments, sights and other well-known places) and geocodes them, so it can take several seconds. Followed by a `maps` block in the `done` event, with the `commentId` and `userId` of every marker. `failed` when the comments cannot be read. |
| `start_user_backfill` | Starting the user backfill | Only starts the run, so `succeeded` follows at once. A new run cancels the running one. |
| `start_comment_backfill` | Starting the comment backfill | Only starts the run, so `succeeded` follows at once. `failed` when a comment backfill is already running. |
| `set_disqus_block` | Blocking the user on Disqus | `failed` for the owner's profile. Re-blocking restarts the period. |
| `lift_disqus_block` | Lifting the Disqus block | |
| `get_user_votes` | Collecting the votes | Adds a `userVotes` block. Without processing it only builds the block, so `succeeded` follows at once. |

New tools can be added to the MCP server at any time. Show a generic label ("Working…") for a name that is not in the
table.

### Search tools

`build_comment_search` and `build_regoring_search` work in two ways:

- **To show** (the usual case: the user wants to see comments or regorozások). The chat builds the search itself,
  without the database, so `started` is followed by `succeeded` at once. The result is a block in the `done` event
  (`commentSearches`, `regoringSearches`); nothing is loaded. `failed` means the query was invalid: Claude is told
  why and usually calls the tool again, so another `started` (new `id`) may follow.
- **To process** (the user asks Claude to summarise, analyse or quote the content, `process: true`). The comments or
  regorings are loaded for Claude, which can take longer, and no search block is returned for that call.

Show the same label in both cases.

## Tools that never appear

| Tool | Why |
|------|-----|
| `show_results` | Internal: attaches users, comments, threads and the blocks (`userImages`, `cadreSheets`, `wordClouds`, `slidingWordClouds`, `heatmaps`, `forumActivities`, `maps`) to the answer. |
| `get_word_cloud`, `get_word_cloud_window` | The chat returns word cloud blocks and the UI builds the cloud. |
| `search_comments`, `get_last_comments`, `get_user_comments` | Comments are listed only through `build_comment_search`, which returns a block. |
| `search_regorings`, `get_last_regorings`, `get_user_regorings` | Regorozások are listed only through `build_regoring_search`, which returns a block. |
| `geocode_places` | The chat calls it itself inside `locate_places`. |
