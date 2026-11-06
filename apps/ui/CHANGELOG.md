# Changelog

## 2026-11-06-1

### Added

- Thread cards (`thread-result`) have an "Idővonal" button that opens the chronology page. On phones (below 576px) the card's action buttons are icon-only segments that share the row equally, with the live badge beside them, so the toolbar neither overflows nor wraps.
- Thread chronology page (`thread-view`) now loads comments in pages and renders them with virtualization.
  - Paging follows the viewport: the next page is fetched when the visible rows reach the end of the loaded comments. The page size scales with the screen height (20–100 root comments). "Összes betöltése" fetches every remaining page (200 per request) and can be stopped.
  - Redesigned header with forum glyph, gradient title, age and loaded-count pills, original/TXT links, and a load progress bar.
  - Floating, glass-style search over the thread's comments (author, name, and message), accent-insensitive. It has previous/next navigation (`Enter` / `Shift+Enter`), `Escape` to clear, and a "csak találatok" filter. On phones it has 44px touch targets and a 16px input font, so iOS does not zoom.
  - Search covers the loaded comments. While more pages exist, it says so and offers "Keresés az összesben", which fetches the rest.
  - Live threads: while the thread is in the live-thread set, the page subscribes to that thread only (`join-thread` / `leave-thread` on the `/live` gateway) and streams its comments and votes. It stops when the thread stops being live, and starts when it turns live. Thread subscriptions are counted per thread and re-joined after a reconnect, and the socket is closed when no room or thread is left. A red "Élő" pill with a count of added comments shows the state, and changed comments flash briefly.
    - A live reply is inserted under its parent (`parentCommentId`) in the order the page already uses. A live root comment (no parent) goes to the top as soon as the first page is loaded, because roots are listed newest first. The order is read from the loaded data, so an oldest-first list also works: there a root waits for the last page, and the "N új hozzászólás betöltésre vár" pill loads it right away. Likes and dislikes update the comment's vote lists in place.
    - If the parent is not loaded and more pages exist, the page loads everything and then inserts the comment.
    - Once everything is loaded, a reply whose parent does not exist is shown as a root rather than dropped.
    - Events are applied in 300 ms batches, and the scroll position is kept when rows are inserted above the viewport.
  - "Függőleges" search toggle: finds words spelled one letter per line (`P`, `É`, `N`, `Z` on separate lines matches `pénz`). It ignores case, accents and blank lines between the letters, and needs at least two letters in a row. Highlighting is off in this mode.

### Changed

- The chronology request sends a viewport-based `limit` and follows `nextCursor` from the response. The txt export is unchanged.
- Replies are drawn as a real tree: elbow connectors into each card, with continuation lines for ancestors that have later siblings. Each comment with replies has a fold/unfold toggle ("N válasz"). Indentation is capped (8 levels, 4 on phones) and deeper replies show a level badge, so cards keep a readable width on small screens. Folding is ignored while searching, and "csak a találatok" shows a flat list.

## 2026-11-04-1

### Added

- Backfill progress over Socket.IO: the comment stream service now relays the `backfill_progress` Kafka topic to clients.
  - Connect to the Socket.IO server at path `/live`. Every client joins the `backfill_progress` room automatically.
  - On connect, the latest snapshot is sent immediately as a `backfill_progress` event, if a backfill has run since the service started.
  - Every later snapshot is broadcast to the room as a `backfill_progress` event.
  - The UI consumes it through `LiveDataService`: `backfillProgress` is a signal holding the latest `BackfillProgressMessage` or `null`. Call `startBackfillProgress()` and `stopBackfillProgress()` to join and leave the room.
  - Payload (`BackfillProgressMessage`): `backfillId`, `status` (`started`, `in_progress`, `completed`, or `failed`), `hours`, `startedAt`, `earliestTime`, `updatedAt`, `finishedAt` (set only in the terminal states), `forumsTotal`, `forumsCompleted`, `totalComments`, `forums` (each with `forumId`, `count`, and `completed`), and `error` (set only when `status` is `failed`).
  - The full schema is in the consumer guide: `docs/consumers.md#backfill-progress` in the comment stream service.
  - Malformed `backfill_progress` Kafka messages are skipped with a warning log instead of stopping the consumer.

### Changed

- The comment stream service's Kafka consumers for live threads and backfill progress now share one base class. The `live_threads` payload and socket events are unchanged.

## 2026.11-1

### Added

- Live threads over Socket.IO: the comment stream service now sends the set of threads that currently have a Disqus live stream.
  - Connect to the Socket.IO server at path `/live`. Every client joins the `live_threads` room automatically.
  - On connect, the current snapshot is sent immediately as a `live_threads` event, if the service already has one.
  - Every later change is broadcast to the room as a `live_threads` event.
  - Payload (`LiveThreadsMessage`): `threads` (every live thread, sorted by `threadId`, each with `threadId` and `forumId`), `added` and `removed` (thread IDs changed since the previous message), and `updatedAt` (ISO 8601 timestamp).
  - Example:

```json
{
  "threads": [{ "threadId": "123456789", "forumId": "spect-forum" }],
  "added": ["123456789"],
  "removed": [],
  "updatedAt": "2026-11-03T20:00:00.000Z"
}
```
