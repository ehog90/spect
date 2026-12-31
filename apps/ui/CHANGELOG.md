# Changelog

## 2026-12-31-1

### Added

- Cadre sheet: **Legutolsó helyek**, the places of the user's 50 newest comments with a place on a map; a comment opens by clicking one of its places. The thread page and the cadre sheet share the map panel (`regor-places-panel`).
- **Térkép** page (menu: Elemzés): every place the AI pipeline found in the comments of the chosen period (6 hours to 1 month, the slider of the statistics page) on one big map, filtered by forum with the forum toggles. A comment is shown, over the map, only when one of its places is clicked; the places can be downloaded as KML.
- Comments with places found by the geolocation step of `spect-ai-pipeline` get a map button in their footer; it opens the places on a map in a dialog, with a KML export.
- Thread details page: **Helyek**, a map of every place named in the thread's comments. Clicking a place shows its comment below the map. Hidden when the thread has none.
- Map popups and the places dialog show the address in two lines (the place, then the rest without postcode and country), readable on phones too; a place in the dialog's list centres the map on it.

### Changed

- The chat's map block and the new maps share one Leaflet component (`regor-places-map`) and the KML export.
- **Megfigyelés** page: the **Geolokálható** switch is now **Geolokáció**, one switch per step of `spect-ai-pipeline` (for now only this one). It calls `PUT`/`DELETE /api/watched-forums/{id}/ai-pipeline/{step}` and reads `aiPipeline` of the forum instead of `geolocatable`.
- **Konténerek** page: `spect-ai-pipeline` is shown as **AI pipeline** instead of `spect-localizer`.

## 2026-12-30-1

### Added

- **Megfigyelés** page: a **Geolokálható** switch on every forum card. When it is on, the `spect-localizer` service looks for places in the forum's new comments.
- Thread details page: **Kommentek megoszlása**, one stacked horizontal bar below the mesh showing each commenter's percentage of the thread's comments, coloured from their profile picture. Below it a compact card of fixed height shows every commenter's percentage and comment count, with their received votes on wider screens (all of it, replies included, in the tooltip); two cards sit side by side on phones.

## 2026-12-28-1

### Added

- Image viewer: the picture can be zoomed and moved inside its frame, without zooming the page. On desktop use the mouse wheel or a trackpad pinch, double-click and drag; on touch screens pinch, double-tap and drag. Buttons in the corner zoom in, out and back to the original size. Very tall pictures still scroll with the wheel, and Ctrl + wheel zooms them.

## 2026-12-26-2

### Added

- Comment menu (cards, thread view, chat): **Részletek** opens the comment's thread page.
- Thread details page: **Kapcsolati háló**, the 3D mesh of who upvoted, downvoted and replied to whom in the thread, with the chat card's vote / reply, cluster and fullscreen controls. It loads when scrolled into view.

### Changed

- The `⋯` menus of comments and thread cards are one shared component: a small grid of icon tiles grouped into **Komment**, **Felhasználó** and **Thread** instead of a tall list.
- Thread details page: uses the full width like the other pages. On wide screens the actions sit next to the title, and the totals and streaming intervals form a sticky side panel next to the participants.
- Thread details page: on wide screens the histogram and the participants' timelines use 1-minute buckets instead of 10-minute ones, with slimmer bars. Needs a backend with `bucketMinutes`.
- Mock server: the dev proxy targets `127.0.0.1`, so API calls no longer wait 10–20 seconds behind the file polling of `start:mock-poll`.

## 2026-12-26-1

### Changed

- Thread cards: the actions are the comment's pill buttons: **Részletek**, and a comment count with **⋯** that opens the same menu as under a comment (chronology, Disqus, original page, TXT). The **Élő** badge moved next to the date.
- While the code of another page downloads, a thin bar shows at the top instead of a full-screen **Betöltés...** overlay. The thread details page opens at once, with the card's header, and shows placeholders until the data arrives.

### Added

- Thread details page (`/thread/:threadId`), opened from a thread card's title or **Részletek** button: the thread's header and activity histogram, live streaming intervals, totals, and a row per participant with their badge, comments and cast votes on a shared timeline, received reactions, and the users they replied to or voted on. Needs a backend with `GET /api/threads/{threadId}` and `/user-activity`.
- Thread lists and search: the activity histogram shades and underlines the intervals in which the thread was streamed live, and the bar tooltip says **élő közvetítés**. While a thread is live, the marking follows the clock. Needs a backend that returns `streamingTimeWindows`.

## 2026-12-25-1

### Added

- Cadre sheet: **Szavazatmérleg**, the votes the user gave and received (the chat's vote balance, now the shared `regor-vote-balance-view`). It covers the last week by default; the period can be set from 6 hours to 31 days with a slider or a quick choice, and filtered to upvotes or downvotes.

### Changed

- Vote balance (cadre sheet and chat): upvotes are a lighter and downvotes a darker tone of the theme or avatar colour. Downvotes are striped in the vote timelines and in the balance bars.
- Cadre sheet: the user and the heatmap's statistics come in one request; the benchmark chart, vote balance, images and label profiles load when scrolled to, and the closed data section renders when first opened.

### Fixed

- Cadre sheet: the images section and the loading skeleton keep their height, so the content below does not jump. Touch targets of the small buttons are larger.

## 2026-12-24-1

### Changed

- Cadre sheet: the word cloud is no longer loaded on scrolling to it; the **Szófelhő betöltése** button loads it.

### Fixed

- Cadre sheet: it refreshes after a Spect block, Disqus block or flagbot change. The user-worker answers these with `names` / `cn`, which `UserDataService` now maps to `lastKnownNames` / `customName`; before, the success toast failed on the answer and the refresh never ran. The other profiles under a label get their names from the same mapping.

## 2026-12-02-1

### Changed

- Comments: the voters are always visible in the user badge, in the tinted bar, on a row of their own under the picture, name and actions, starting in line with the name (the badge's corner radius is fixed, so it does not change with the extra row). They are overlapping profile pictures, each with a small green 👍 or red 👎 for the direction of its vote. At most 20 are shown; with more, a **+N** button at the end opens the full list inside the badge (**Kevesebb** closes it). The voter list below the comment and the **Szavazók** menu item are gone. New `regor-comment-voter-stack`; `regor-comment-user-badge` takes `upvoters`, `downvoters` and `votesVisible` and emits `votesToggled`; `regor-comment-votes` is removed.

## 2026-11-27-1

### Added

- **SPECT.AI** (`/chat`, in the sidebar under *Elemzés*): a chat that answers questions about the SPECT data through `POST /api/chat` (the `spect-chat` service). The answer streams in as Markdown (raw HTML in it is shown as text, remote images are not loaded), with a status line while it is on its way (the current tool step and a rotating quip), and what it is about as compact sources: users, threads, comments (text with their pictures as small tiles), the pictures of the `userImages` blocks as a grid (loaded with the block's `limit`, `imageKind` and `forumId` from `GET /api/media/by-user/{userId}`, opening the media viewer) the cadre sheets of the `cadreSheets` block (opening in the side panel) and the word clouds of the `wordClouds` block (the cadre sheet's word cloud, loaded with the block's `days` and `hungarianStem`; its slider does not change the cadre sheet's saved window). `heatmaps` blocks show the regular activity heatmap of a user (loaded with the viewer's time zone) or of every user with a label. Questions and answers are chat bubbles. Follow-ups keep the conversation; **Új beszélgetés** starts over and deletes the old one on the server. Answers can be stopped, and failed ones sent again. The conversation is kept in `localStorage`, so it survives a reload. `marked` is a new dependency.
- Caddy and the dev proxy route `/api/chat` to `spect-chat` (port 5040) ahead of the general `/api` route.

## 2026-11-26-1

### Added

- Container metrics (`/container-metrics`): the trend chart has a range switch (**Élő**, **6 ó**, **24 ó**, **3 nap**, **7 nap**). The ranges beyond the live hour are loaded from `GET /api/container-metrics/history` (needs backend changelog version 2026-11-26-1), refreshed every minute while open, and shown over their whole window, so missing data is visible as empty space. Lines break where the monitor delivered nothing. Above the chart: average, peak (with its time) and latest value of the visible services. Drag to zoom on desktop, pinch on touch screens.
- The live hour is filled from the same endpoint when the page opens, so the charts and the tile trends no longer start empty.

### Changed

- Container metrics page redesigned after the comment search: status header, six summary tiles with trends, resource panel (CPU / memory / network / disk as a split and a trend, with one clickable legend for both) and one card per service with per-replica meters. Known services have a fixed icon and colour (`CONTAINER_SERVICE_PRESETS`); the others are grouped as "Egyéb" in the charts.
- Container metrics: services have brand logos where there is one (`simple-icons` is a new dependency: .NET, Angular, MongoDB, Redis, Socket.IO, Kafka, Docker, Go, MCP) and Hungarian names. In the charts, the services without their own colour are no longer lumped together: the legend's **Egyéb** row opens into one row per service, and the donut and trend show them separately in shades of grey (lines also differ by dash pattern).
- `LiveDataService.containerMetrics` (a signal holding a map) is replaced by the `containerMetricsEvents` stream; the page keeps the state.

## 2026-11-25-2

### Changed

- Media viewer: on large screens (1200px and up) the modal is a wide workspace with the picture on the left and its comments always visible on the right, so the **Kommentek** / **Teljes kép** toggle is hidden there. Phones and tablets keep the existing layout and toggle. New `xl` modal size (`RegorModalSize`), which behaves like `lg` below 1200px.
- Media viewer: very tall pictures (less than 40% of the stage width when fitted whole) are shown at the stage's width, never beyond their natural width, and scroll vertically, instead of shrinking to a narrow strip. `regor-still-image` `settled` now emits the natural size (`null` on error).

## 2026-11-25-1

### Changed

- Comment search no longer has a result limit. It loads 50 comments at a time and requests the next page (`before` cursor of the oldest loaded comment) as you scroll near the end of the list, until the server has nothing more. A failed page shows a retry button. The **Keresési limit** slider and the NGXS `commentSearch` state are removed.

## 2026-11-23-1

### Added

- Saved searches. The comment search page has a **Mentés** button that saves the texts, users, forums and operator (not the result limit) under a name, and a link to the new **Mentett keresések** page (`/saved-searches`, also in the sidebar). Each card shows the search with user and forum badges; one click on the card runs it, the trash button deletes it. Needs the backend API and MongoDB collection described in `docs/saved-searches.md`.

## 2026-11-15-1

### Changed

- Outdated users history chart follows the `UserBackfillRun` snapshot schema (`user_backfill_runs`). Series are keyed on the `series` field (`UserBackfillSeries`), not the display name. The component is now `UserBackfillRunsChartComponent` (`regor-user-backfill-runs-chart`).
- New `Run time (sec)` series on its own right axis. Points with a `null` value (total users and progress while a run is counting) are left as gaps.
- Snapshot status labels include `counting` ("Számlálás") and `cancelled` ("Megszakítva").
- The run history chart and the cadre sheet benchmark chart ("Elfogadottság") are gradient area charts with a shared look (`area-chart.helper.ts`): faint gridlines, a marker on the newest point, and a card-style tooltip.
  - Hungarian UI strings: the zoom reset button ("Nagyítás visszaállítása"), month and weekday names, number separators, and the run history series names (previously English from the API).
  - Phone layout (≤520 px): shorter chart height, centred legend, smaller axis labels, and the run history's two right-hand axes hidden (the tooltip still shows those values). On touch screens only pinching zooms, so a one-finger drag scrubs the tooltip.

## 2026-11-13-1

### Changed

- Notification status ("Értesítések") lives in a new NGXS `notification` state (`UNKNOWN`, `DISABLED`, `ENABLED`, `EXPIRED`, `ERROR`). The sidebar bell and the settings toggle both read it, so the bell updates as soon as notifications are enabled.
- Firebase is used through the modular `firebase` SDK directly. `@angular/fire` and the compat packages are removed.
- Push registration uses `register`/`onRegistered` (Firebase Installation ID) instead of the deprecated `getToken`. The registration ID sent to the backend is now an FID.

### Fixed

- Enabling notifications failing with `No provider found for Messaging` / `app.auth is not a function`, caused by duplicate `@firebase/app` copies in `node_modules`.
- A failed registration no longer attempts to write an empty token to the Firebase database.

## 2026-11-11-1

### Changed

- Cadre sheets ("Káderlap") are tinted from the user's avatar palette, as the user header already was. The sheet, its cards, subcomponents, the heatmap, search, buttons, and the Elfogadottság chart labels follow the palette. Sheets without an avatar palette keep the current theme colours.
- The modal wrapping a cadre sheet takes the same tint: its frame, title, close button and scrollbar.
- The cadre sheet is called "Káderlap" (was "Felhasználó" in the modal titles, and "Káderlapok" elsewhere) in the header, search, comment, thread, last-active-users and user-result views.
- Avatar palettes are cached per user ID (up to 500 users), so a cadre sheet can be tinted before its avatar loads.

### Fixed

- Avatar palette extraction failing in production after one cross-origin avatar had tainted the shared canvas. Each extraction now resets the canvas, so later avatars are still sampled.

## 2026-11-09-1

### Added

- Outdated users backfill progress (the cron-triggered refresh of outdated user data, not started by a user) over the `outdated_users_backfill_progress` Socket.IO room on `/live`. Consumer details: [docs/outdated-users-backfill-progress.md](docs/outdated-users-backfill-progress.md).
  - Backfill page: a "Felhasználói adatok visszatöltése" panel with status, progress bar, and processed/total, updated, failed and start-time stats. It shows an empty-state message when no run has been received.
  - Header: a pill (user-clock icon) shows `processed/total` while a run is going and links to `/backfill`.
  - `LiveDataService` exposes the latest snapshot as `outdatedUsersBackfillProgress`, with `startOutdatedUsersBackfillProgress()` and `stopOutdatedUsersBackfillProgress()`.
- New `counting` status, published before the outdated users count runs. Its `total` is `null` until the count finishes; the UI shows "Számlálás…" with an indeterminate bar, and `total` is typed `number | null`.

## 2026-11-08-1

### Changed

- "Éppen aktív felhasználók" page redesigned.
  - Data comes from the `recent_active_users` Socket.IO room (joined on page open, left on close) instead of the `/api/users/recent-user-activity` request, so it updates live. A "Kapcsolódás…" note appears next to the activity window only while the socket is disconnected.
  - Each forum is a card with a badge that holds the forum icon, name and active-user count. Forums without active users stay as a compact card, so forums appearing or disappearing do not shift the page.
  - Users are tiles with avatar, name and a "last comment" label ("most", "N perce", "N órája", "N napja") that refreshes every 10 seconds. A green ring marks users active within the last minute. The old per-user comment-count badge is removed, because the snapshot carries no counts.
  - Inline search over the active users (name, display name, user name; accent-insensitive; `Escape` clears).
  - Tiles open the cadre sheet in a side modal, as in the comments.
  - Fixed-size tiles, skeleton placeholders and a reserved search clear button avoid layout shifts while data loads.

## 2026-11-07-1

### Added

- Interaction views (3D mesh and live replay): a "Megjelenítés beállításai" button in the toolbar opens a modal with the secondary options, so the toolbars keep only the primary controls. Each view has its own, independently persisted settings.
  - View: auto-rotate (both views), clique clustering and mutual love/hate highlighting (mesh), pulsating arrows (replay).
  - Lines: "Távolság" (the distance between the user badges, i.e. the length of the lines), an overall line-thickness multiplier, and how strongly thickness follows the interaction count (0% uniform, 100% proportional, above that exaggerated). "Alapértelmezések" resets these three for the view. The mesh stretches its cached layout without a new force simulation, and the replay moves nodes, lines and arrows in place, so playback is not interrupted.
- New persisted `interactionView` NGXS store (localStorage) with separate `mesh` and `replay` slices holding all of the above.

### Changed

- Auto-rotate, clique clustering and the love/hate highlight moved from the `vote` store to `interactionView.mesh`, so these three are reset once to their defaults. The replay's auto-rotate and arrows are now persisted too.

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
