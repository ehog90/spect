# Changelog

## 2026-12-31-1

### Added
- Comments carry the `geo` field written by the geolocation step of `spect-ai-pipeline` (the places named in the text, with their coordinates) in every comment response.
- `GET /api/comments/places?hours=&forumIds=&limit=` returns the comments of the last `hours` (1–744, default 24) with at least one geocoded place, newest first, at most `limit` (1–2000, default 1000); without `forumIds` from every forum.
- `GET /api/comments/by-user/{userId}/places?limit=` returns the user's newest comments with at least one geocoded place, at most `limit` (1–500, default 50).
- Three partial indexes on `comments-all` hold only the comments with a geocoded place (`geo.places.geocoded.lat` is a number): `geo_located_time_forum` `{ comment.time: -1, forum: 1 }`, `geo_located_user_time_forum` `{ comment.author.userId: 1, comment.time: -1, forum: 1 }` and `geo_located_thread_time` `{ thread.threadId: 1, comment.time: -1 }`. The three places endpoints use them. The API creates them at startup; the first start builds them over the whole collection, which takes a while, but they stay small.
- `GET /api/threads/{threadId}/places` returns the comments of a thread with at least one geocoded place, newest first.

### Changed
- `spect-localizer` is now `spect-ai-pipeline`, which runs several Claude-based steps on the comments; geolocation is the first. Each step is switched on per forum: the watched forum's `geolocatable` flag is replaced by `aiPipeline` (`{ "geolocation": true }`).
- `PUT` and `DELETE /api/watched-forums/{disqusId}/ai-pipeline/{step}` switch a step on and off (`400` for an unknown step). They replace `PUT`/`DELETE /api/watched-forums/{disqusId}/geolocation`.
- Every change of a watched forum (`PUT /api/watched-forums`, `DELETE /api/watched-forums/{disqusId}`, the `activation` and `ai-pipeline/{step}` endpoints) publishes the forum's ID on the Redis channel `spect:watched-forums-changed`. It is only a signal: `spect-ai-pipeline` reloads the forums from MongoDB on it. A failed publish is logged and does not fail the request.

### Migration
- The `geolocatable` flag is not migrated automatically: without the migration every forum has geolocation off. Run it in this order:
  1. With `LOCALIZER_BATCH_PROCESSING=true` only: the open Claude batches of `spect-localizer` (topic `localizer_batches`) are not taken over. Before deploying, wait for the log line `📬 Batch … is stored` of the last one, or accept that their comments stay without `geo`.
  2. Deploy (`scripts/deploy.sh`). It starts `spect-ai-pipeline`, whose new consumer group `spect-ai-pipeline` starts at the end of the `comments` topic. The old `spect-localizer` container is no longer in `compose.yaml` and keeps running as an orphan; it stops analysing once the command below has removed `geolocatable` (within its 10-minute forum refresh).
  3. Run the command below right after the deploy. It can be run again safely.
  4. `docker compose restart spect-ai-pipeline`: the command changes MongoDB directly and sends no Redis signal, so the service reads the switched on forums only after a restart.
  5. Remove the old container and its Kafka state: `docker compose up -d --remove-orphans`, `docker compose exec spect-redpanda rpk group delete spect-localizer` and `docker compose exec spect-redpanda rpk topic delete localizer_batches`.
- The command (the image is `mongo:4.4.6`, which has the `mongo` shell and no `mongosh`):
  ```sh
  docker compose exec spect-mongo mongo disqus-finder-dotnet --quiet --eval '
    const forums = db.getCollection("watched-forums");
    printjson(forums.updateMany({ geolocatable: true }, { $set: { "aiPipeline.geolocation": true } }));
    printjson(forums.updateMany({ geolocatable: { $exists: true } }, { $unset: { geolocatable: "" } }));
  '
  ```
- Check it: no forum has `geolocatable` any more, and the ones that had it on have `aiPipeline.geolocation: true`.
  ```sh
  docker compose exec spect-mongo mongo disqus-finder-dotnet --quiet --eval '
    db.getCollection("watched-forums").find({}, { disqusId: 1, aiPipeline: 1, geolocatable: 1 }).forEach(printjson)'
  ```

## 2026-12-30-1

### Added
- Watched forums have a `geolocatable` flag (default `false`): the new `spect-localizer` service (now `spect-ai-pipeline`) looks for places in the comments of these forums. `PUT /api/watched-forums/{disqusId}/geolocation` turns it on, `DELETE` turns it off.

## 2026-12-28-1

### Changed
- Thread search (`/api/threads/search`, `/search/stream`, the filtered lists and the MCP `search_threads` tool) is faster: threads store `q` (`cleanTitle` and `slug` on two lines), and a `{ t: -1, q: 1 }` index lets MongoDB run the regex on index keys, reading only the matching threads. Results are unchanged.
- The one-off `q` backfill is gone: the existing threads have it, so search uses the index from startup. A database restored from a backup without `q` needs it filled by hand, or search misses those threads.
- `spect-comment-processor` uses the Kafka consumer group `spect-comment-processor` instead of `spect-dotnet-backend` (`compose.yaml`). Copy the old group's offsets before deploying, or the new group starts at the end of the topics.

## 2026-12-26-2

### Added
- `GET /api/threads/{threadId}/stats` and `/user-activity` accept `bucketMinutes` (`1`, `2`, `5` or the default `10`). Finer stats are counted from the comments and `votesWithTime`. See [`docs/api/threads.md`](docs/api/threads.md#get-apithreadsthreadidstats).

### Changed
- `GET /api/threads/{threadId}/user-activity` returns up to 50 `partners` per user instead of 8, for the thread's interaction mesh.

## 2026-12-26-1

### Added
- `GET /api/threads/{threadId}` returns one thread object.
- `GET /api/threads/{threadId}/user-activity` returns what each user did in a thread: comments and votes cast per 10-minute bucket, reactions received and whom they replied to or voted on. See [`docs/api/threads.md`](docs/api/threads.md#get-apithreadsthreadiduser-activity). The API creates a `{ t: 1 }` index on `votesWithTime` at startup.
- Thread objects (`GET /api/threads`, `/today`, `/search`, `/search/stream`, `/by-forum/{forumId}` and the chronology response) have an optional `streamingTimeWindows` array: the UTC intervals in which comment-broker streamed the thread live. See [`docs/api/threads.md`](docs/api/threads.md#thread-object).

## 2026-12-09-6

### Removed
- `SpectBackend.Mcp` and `SpectBackend.Chat`: they moved to NestJS as [`apps/mcp`](../mcp) and [`apps/chat`](../chat), with the same endpoints, MCP tools, prompts, resources and stored conversations. `spect-mcp` and `spect-chat` in `compose.yaml` build from `docker/nest.Dockerfile`. The chat docs are in [`apps/chat/docs`](../chat/docs).
- The NuGet packages only these projects used: `Anthropic`, `ModelContextProtocol`, `ModelContextProtocol.AspNetCore`, `Microsoft.Extensions.Hosting`, `Microsoft.Extensions.Http`.

## 2026-12-09-5

### Fixed
- deployment.sh: `no configuration file provided` — the script runs from the git root, where there is no compose file; now `COMPOSE_FILE` points to the `docker-compose.yaml` next to the script when the git root has none (an already set `COMPOSE_FILE` or a compose file in the git root still wins).

## 2026-12-09-4

### Fixed
- deployment.sh: `--progress=plain` is a global compose flag, now `docker compose --progress=plain build` (it failed after `build`).

## 2026-12-09-3

### Changed
- MCP: the default of `GEOCODERS` is `nominatim` only (Photon is off); set `GEOCODERS=photon,nominatim` to turn it back on.

## 2026-12-09-2

### Changed
- MCP: geocoders have a precedence: `GEOCODERS` (comma-separated, default `photon,nominatim`; also in `docker-compose.yaml`, with `PHOTON_URL` and `NOMINATIM_URL`) lists the geocoders in the order they are tried. Photon (parallel, fast) comes first; Nominatim is used when Photon fails (a failed geocoder is skipped for a minute) or finds nothing. When every geocoder fails, the call fails; an unknown name stops the start. `GEOCODER` is gone. `PhotonClient` is back, `ChainedGeocoder` tries the list. Only `nominatim` as `GEOCODERS` gives the previous behaviour.

## 2026-12-09-1

### Changed
- MCP: geocoding uses OpenStreetMap Nominatim only; Photon (`PHOTON_URL`, `PhotonClient`, `GeocodingService`) is removed. `geocode_places` now looks its places up one by one (Nominatim allows one request per second), so 10 places take about 10 seconds. Results are still cached for 12 hours.
- MCP: the geocoder is pluggable: the tools use the `IGeocoder` interface, and the `GEOCODER` environment variable (default `nominatim`) selects the implementation at start; an unknown name stops the start with the list of available ones. To add a geocoder, implement `IGeocoder` and add a case in `Program.cs`. The chosen geocoder is logged at start.
- MCP: fewer tokens for geocoding: `geocode_place` returns 1 match by default (was 3; `limit` up to 5 for an ambiguous place), and the descriptions of `geocode_place`, `geocode_places` and the server instructions are shorter.
- MCP: less log noise: `Microsoft.AspNetCore` and `System.Net.Http.HttpClient` log warnings and errors only. `ModelContextProtocol` is not filtered, so the MCP queries (tool calls) stay in the log.

## 2026-12-06-1

### Added
- MCP: new tools `get_forum_last_thread_text` and `get_thread_text`: a whole thread as one compact text (a header, then `[time] author: message` per comment, replies indented), the same text as `GET /api/threads/chronology/{threadId}/txt`, for reading or analysing a thread with the fewest tokens. The text is now built by the shared `ThreadChronologyText`.
- MCP: new tool `get_user_block`: says whether a user is blocked and returns the block type (with its Hungarian name), `Since` and `Until` and the same dates formatted in the asked `language` (default `hu`), `timeZone` (default `Europe/Budapest`) and `format`. Its description gives the answer style, for example "Nincs blokkolva Jinks", "Jinks jelenleg kisblokkon van eddig: holnap 11:12", "Jinks megablokkon van határozatlan ideig."

### Changed
- MCP: `search_users`, `get_user_details` and `get_user_last_names` no longer return `Blocked`, `Flagbot`, `JoinDate` and `LastSeen`, and the MCP no longer reads them from the user worker. The user results now include `DisqusBlocked` (`Type`, `Since`, `Until`; null when not blocked; the description gives the Hungarian names kisblokk, középblokk, nagyblokk, megablokk). The user name fields are described with Hungarian terms: `CustomName` is "SPECT-es név", `DisplayName` is "főelnevezés", `OtherNames` are "egyéb ismert nevek", `Label` is "gyűjtőcímke". The `Status` description gives aktív (ALIVE) and törölt (DELETED), and the activity prompt asks to flag users with a Disqus block.

## 2026-12-04-1

### Changed
- Chat: the conversation `summary` (its name) is now written after the first answer, from the first prompt and the answer, so a vague first prompt no longer gives a nonsense name. The `summary` still arrives in the same `done` response; the first turn waits for one small extra model call. The `/user`, `/forum` and activity commands are named the same way, no longer by the command text, and the first ordinary message after such a command writes the name again (stored as `summaryFromCommand` on the conversation).

## 2026-12-03-7

### Added
- Chat: a sent message can be edited, as in Gemini. `POST /api/chat` takes `editTurnIndex` (with `conversationId`): the turn with that `index` and every later turn are dropped, and the edited `message` is answered from the history before it. The old turns are replaced in MongoDB only when the new answer is done, so a failed edit (`error` event) changes nothing. Editing turn `0` writes the conversation `summary` again. A turn that does not exist gives `400` (JSON) or an `error` event (SSE). The UI flow is in [`chat.md`](../chat/docs/chat.md#editing-a-sent-message).

## 2026-12-03-6

### Added
- Chat: the answer has a `mapComments` block (`{ commentIds }`, at most one) with the IDs of the comments that name the places of the `maps` block, in marker order, each once. The UI downloads them with `POST /api/comments/by-ids`. Older turns have no `mapComments` (read it with `?? []`). See [`chat-map.md`](../chat/docs/chat-map.md).

### Changed
- Chat: the comments of the map's markers are never attached to the answer (`comments`), even when Claude passes their IDs to `show_results`. The text no longer lists, names or summarises the places: one short sentence with the number of places found (and the ones not found), because the places are on the map.

## 2026-12-03-5

### Changed
- Chat: the places of comments are now called **háromszögelés** (triangulation) in the system prompt and in the descriptions of `locate_places`, `get_forum_comments` and `get_forum_last_thread_comments` (the `forGeolocation` parameter keeps its name). "Háromszögeld a Présház kommentjeit" starts `locate_places`, and so do "geolocation", "geolokáció", "geolocate", "helymeghatározás" and similar requests: the system prompt and the tool description name them as the same thing.
- Chat: `locate_places` also takes monuments, sights, bridges, mountains, stations and other well-known places named on their own ("a Lánchídnál", "Hősök tere"), and adds their city or country from the model's knowledge ("Lánchíd, Budapest") for the geocoder.
- Docs: [`chat-map.md`](../chat/docs/chat-map.md) describes the `locate_places` flow; [`chat-tool-events.md`](../chat/docs/chat-tool-events.md) lists the `locate_places` tool event and notes that `geocode_places` no longer appears.

## 2026-12-03-4

### Added
- Chat: the `locate_places` tool (`forumId`, and `lastHours`, `lastThread` or `limit`) turns the comments of a forum into map markers on the server, as structured data: it reads the comments, a separate model call extracts the places as JSON (`commentId`, query, label, zoom), `geocode_places` finds the coordinates, and each marker gets its `commentId` and `userId` from the comment. Claude gets only the counts (`comments`, `located`, `notFound`), so it can no longer lose an ID or a coordinate by retyping it in `show_results`. `CHAT_PLACE_MODEL` sets the extraction model (default `CHAT_MODEL`).

### Changed
- Chat: `geocode_places` is no longer given to Claude (the chat calls it inside `locate_places`); the system prompt tells Claude to use `locate_places` for the places of comments. `geocode_place` stays for a place the user asks about directly.

## 2026-12-03-3

### Changed
- MCP: geocoding tries Photon first (`PHOTON_URL`, public Komoot instance by default; up to 4 requests in parallel) and falls back to Nominatim for a place Photon does not find, or for a minute after a Photon failure. `geocode_places` looks its places up in parallel. A Photon match is accepted only when the first part of the query appears in it as whole words (Photon always returns its nearest fuzzy match).
- MCP: `geocode_places` requires the `commentId` of every place and no longer takes or echoes `userId`; `geocode_place` lost its `userId` parameter. The chat takes the marker's author from the comment, so `commentId` and `userId` are filled for every comment place. Use `geocode_place` for a place without a comment.
- MCP: with `forGeolocation`, the comment result has no `Threads`, `Authors`, `AuthorUserId`, `ThreadId` or `Images` (fewer tokens per comment).
- Chat: Claude gets only `commentId`, `lat`, `lon` and `type` per place from `geocode_places` (`found: false` with the query for a place not found); the address stays on the server for the marker. The geolocation part of the system prompt is shorter.
- Chat: for a map of comment places the answer is one short sentence (how many places); it no longer summarises the comments.

## 2026-12-03-2

### Added
- MCP: `get_forum_comments` and `get_forum_last_thread_comments` take `forGeolocation` (default false). It removes quoted lines (`>`), HTML, links and extra whitespace from each text, cuts texts at 1500 characters, and leaves out comments with fewer than three letters left. `Skipped` in the result counts the left-out comments (0 without it). The chat prompt tells Claude to set it when it reads comments for places.

## 2026-12-03-1

### Added
- API: `POST /api/comments/by-ids` with `{ "commentIds": [...] }` returns up to 1000 comments by Disqus ID, in the order of the IDs (unknown IDs skipped, `400` for none or more than 1000). A POST, because of the many IDs. See [`docs/api/comments-by-ids.md`](docs/api/comments-by-ids.md).
- Chat: the comments that name the places are no longer attached to the answer (`comments` / `users`) for a map: the UI takes the `commentId` of each marker and loads the comments with `POST /api/comments/by-ids`. `marker.userId` is still filled by the chat. Older turns have the comments in `comments` / `users`. See [`docs/api/chat-map.md`](../chat/docs/chat-map.md).

## 2026-12-02-10

### Added
- MCP: `geocode_places` looks up up to 10 places in one call (best match each, `commentId` and `userId` echoed), instead of one `geocode_place` call per place.

### Changed
- MCP: `get_forum_comments` and `get_forum_last_thread_comments` return a compact form: thread titles (`Threads`) and author names (`Authors`) are listed once, and each comment has only `Id`, `Time`, `AuthorUserId`, `ThreadId`, `Text`, `Images`. These two tools are new, and only the chat's Claude reads them.
- Chat: `show_results` `maps` markers need only `label`, `lat`, `lon`, `commentId`; the chat fills `address` and `userId` from the geocoding call and the comment. No change to the response format. The chat remembers geocoding results of `geocode_place` and `geocode_places`.

## 2026-12-02-9

### Fixed
- Chat: map markers lost `commentId` and `userId` when Claude did not repeat them in `show_results`. `geocode_place` now takes `commentId` and `userId` (ignored by the search). The chat remembers them with the coordinates of that call, and fills them into any marker with the same coordinates, before the comment's author is looked up. No change to the response format.

## 2026-12-02-8

### Changed
- MCP: the same rule as `get_forum_comments` now holds for `get_user_comments` (`lastHours` or `from` given: no cap on the number of comments, `limit` optional, 0 reads them all in the DAO; without them: last 24 hours, `limit` 1-1000, default 100) and `get_last_regorings` (`days` given: no cap, `limit` optional; without it: 14 days, `limit` 1-200, default 50). `get_last_comments`, `search_comments`, `search_regorings` and `get_user_regorings` have no period parameter (fixed 31 days or paged by cursor) and keep their limits. The chat prompt tells Claude to pass a period the user names without a limit.

## 2026-12-02-7

### Changed
- MCP: `get_forum_comments` has no upper limit on the number of comments when `lastHours` is given: without `limit` it returns every comment of the period (up to 744 hours), and a given `limit` is not capped at 200. Without `lastHours` it still returns the last hour, at most 200 comments (`limit` default 50). `Truncated` is false when nothing was capped.

## 2026-12-02-6

### Changed
- `geocode_place` returns less, to save tokens: only `displayName` (shortened to the first two parts and the country), `lat`, `lon` (4 decimals) and `type`. The category, importance and bounding box are gone, and matches within about 11 metres of each other are merged. No change to the chat response.

## 2026-12-02-5

### Fixed
- Chat: a map marker with a `commentId` now always carries the comment's author as `userId`, and the comment and the author are always in `comments` and `users` of the answer. Before, Claude often gave only the comment ID. The chat now takes the author from the loaded comment and loads the user itself. See [`docs/api/chat-map.md`](../chat/docs/chat-map.md).

## 2026-12-02-4

### Added
- Chat: `MapMarker` has a new `approximate` boolean: true when the marker only approximates a vague area or direction ("Szaharától délre", shown by the nearest named region). Stored turns lack it: read `approximate ?? false`. See [`docs/api/chat-map.md`](../chat/docs/chat-map.md).

### Changed
- `geocode_place` and the chat prompt: when a name is not found (Hungarian exonyms such as "Dolomitok"), Claude retries with the local or English name ("Dolomiti"), at most twice; when nothing is found it says so and adds no marker.

## 2026-12-02-3

### Added
- MCP: `get_forum_comments` (comments of one forum from the last `lastHours` hours, 1 by default, at most 744; `limit` 1-200, 50 by default; `Truncated` says when more were posted) and `get_forum_last_thread_comments` (the forum's newest created thread and its latest `limit` comments, replies included). Both return the comments to Claude; the chat uses them only when the user asks to read or analyse comments, otherwise it shows them with `build_comment_search`. No change to the chat response; the `tool` events are described in [`docs/api/chat-tool-events.md`](../chat/docs/chat-tool-events.md).

## 2026-12-02-2

Incremental to 2026-12-02-1.

### Added
- Chat: `MapMarker` has a new `userId` (Disqus ID of the author of the comment that mentions the place; `null` with `commentId` for a direct question). The marker's comment and author are also added to `comments` and `users` of the answer. Stored turns from before this release lack `userId`: read it with `?? null`. See [`docs/api/chat-map.md`](../chat/docs/chat-map.md).

## 2026-12-02-1

### Added
- MCP: tool `geocode_place` (forward geocoding with the free OpenStreetMap Nominatim; `NOMINATIM_URL` overrides the public instance). Serialised to one request per second, cached for 12 hours, identifying User-Agent. Returns `displayName`, `lat`, `lon`, `category`, `type`, `importance`, `boundingBox` (`[south, north, west, east]`).
- Chat: `ChatResponse` has a new array, `maps` (empty otherwise, never null; read stored turns with `?? []`). At most one `MapBlock { markers: { label, lat, lon, address, commentId, zoom }[] }`. It is sent for "Hol van Sal Rei?" style questions, and when the comments the user asked to analyse mention a place. Coordinates come only from `geocode_place`. See [`docs/api/chat-map.md`](../chat/docs/chat-map.md).

## 2026-12-01-5

Incremental to 2026-12-01-4.

### Added
- MCP: forums are resources. The resource template `spect://forums/{forumId}` (`application/json`) returns the watched forum (`disqusId`, `name`, `deactivated`). `completion/complete` offers matching forum IDs for its `forumId`. A new prompt, `forum` (`forumId`: an ID or a `spect://forums/…` URI), embeds the forum resource and asks for the actions.
- Chat: `/forum @name` (`command.prompt = "forum"`) is answered without Claude. It returns a new `forumActions` block: the picked forum, hydrated from `GET /api/watched-forums/{disqusId}`, plus the actions to offer (activity graph for 1 or 7 days, last active users, last comments, last regorings, newest threads). The UI sends the chosen action's `message`, and its `command` when set (the last active users action runs `/last_active_users` for the forum, without Claude).
- Chat: `GET /api/chat/mentions/forums?q=&limit=` gives the active forums for the `@` menu of `/forum`, as `spect://forums/{forumId}` resources (through `search_forums`). An empty `q` returns all active forums.
- Chat: `ChatResponse` has a new array, `forumActions` (empty otherwise, never null).

See [`docs/api/chat-forum-command.md`](../chat/docs/chat-forum-command.md) and the UI guide [`docs/api/chat-commands-ui-guide.md`](../chat/docs/chat-commands-ui-guide.md).

## 2026-12-01-4

Incremental to 2026-12-01-3.

### Changed
- Chat: `/last_active_users` and `/last_active_threads` are answered without Claude. They always return a block with the parameters only, and the UI loads the list: `lastActiveUsers` (`forumId`, `count`) from `GET /api/users/recent-user-activity`, `lastActiveThreads` (`hours`, `count`, `search`) from `GET /api/threads`. A message that is only `/last_active_users` or `/last_active_threads`, sent without `command`, is treated the same way. A `count` or `hours` that is not a whole number fails the turn with "The command could not be run: …".
- Chat: `ChatResponse` has two new arrays, `lastActiveUsers` and `lastActiveThreads` (empty otherwise, never null).

### Added
- API: `GET /api/users/recent-user-activity` takes optional `forumId` and `limit` (users per forum, 1-200). Without them it works as before.

See [`docs/api/chat-activity-commands.md`](../chat/docs/chat-activity-commands.md).

## 2026-12-01-3

Incremental to 2026-12-01-2.

### Added
- MCP: users are resources. The resource template `spect://users/{userId}` (`application/json`) returns the user's details. `completion/complete` offers matching user IDs for its `userId`. A new prompt, `user` (`userId`: an ID or a `spect://users/…` URI), embeds the user resource and asks for the actions.
- Chat: slash commands. `POST /api/chat` takes an optional `command: { prompt, arguments }`. `/user @name` (`command.prompt = "user"`) is answered without Claude. It returns a new `userActions` block: the picked user, hydrated from `GET /api/users/{userId}`, plus the actions to offer (cadre sheet, pictures, heatmap, word clouds, last comments and regorings, cast / received votes and the vote balance for 24 hours, Disqus block, and lifting the block when the user is blocked). The UI sends the chosen action's `message` as the next message. Other prompts (`last_active_users`, `last_active_threads`) send the prompt's text to Claude.
- Chat: `GET /api/chat/prompts` lists the slash commands for the `/` menu. `GET /api/chat/mentions/users?q=&limit=` gives the users for the `@` menu, as `spect://users/{userId}` resources (through `search_users`).
- Chat: a `command` whose prompt is unknown fails the turn with "The command could not be run: …".

See [`docs/api/chat-user-command.md`](../chat/docs/chat-user-command.md).

## 2026-12-01-2

Incremental to 2026-12-01-1.

### Fixed
- Chat: a bare "regor" in a request ("Mutasd meg regor 1 napos szófelhőjét") now means the user called regor, not regorings. Only regorozás / regorozott / regoring mean regorings. The system prompt, the `build_regoring_search` description and the MCP server instructions all say this.

### Added
- Chat: a new `userChoices` field in `ChatResponse`. When a name in the question matches several users and Claude cannot tell which one is meant, it no longer asks back in plain text. It sends a `UserChoiceBlock` (`query` plus `options`) and does nothing else with that name in the turn. The block is **hydrated**: every option has the full `User` from `GET /api/users/{userId}`, plus `displayName`, `username` and `reply`. The UI sends the chosen option's `reply` (`displayName / username`) as the next message, and Claude answers the original question for that user. See [`docs/api/chat-user-choice.md`](../chat/docs/chat-user-choice.md).

## 2026-12-01-1

Incremental to 2026-11-30-6.

### Added
- `GET /api/votes/user-votes-received?userId=&vote=&from=&to=` (or `lastHours=`), `limit=`: the upvotes and/or downvotes a user's comments posted in the window received: totals, the top voters, forums, threads, a timeline, and the newest voted comments as full `Comment` objects with their counts.
- `GET /api/votes/user-vote-balance?userId=&vote=&from=&to=` (or `lastHours=`): the votes a user gave and received in the window, side by side, with the top vote partners (given to / received from) and a timeline of both directions.
- MCP tools `get_user_votes_received` and `get_user_vote_balance`. They use the same cursor-and-reduce approach as `get_user_votes`, and have the same `process` flag.
- Chat: two new `ChatResponse` block lists, `userVotesReceived` and `userVoteBalances`. They hold only the parameters, like `userVotes`. "Hány upvote-ot kapott Jinks?" / "Kitől kapott dánvótot?" goes to the received tool. "Adott és kapott szavazatai", "szavazatmérlege" goes to the balance tool. "Mit upvote-olt?" stays `get_user_votes`. See [`docs/api/chat-user-votes.md`](../chat/docs/chat-user-votes.md).

## 2026-11-30-6

Incremental to 2026-11-30-5.

### Changed
- Chat: users are named in the answer text as "customName (Disqus name)". When there is no custom name, the `otherNames` entry that matched the searched name (or the first one) is used, followed by the Disqus name in brackets. When there is neither, only the Disqus name is used. The Disqus name is the name the user chose on Disqus. The system prompt, the MCP server instructions and the user tool descriptions all say this. Fields Claude fills in, such as `disqusBlockChoice.userName`, get only the main name.
- Chat: Claude no longer drops a `search_users` result just because its Disqus name differs from the searched name. It checks `customName`, every `otherNames` entry and `lastKnownNames`, and ignores punctuation, spaces, hyphens, accents and case.
- MCP users (`search_users`, `get_user_details`) have a new `disqusName` field: the most recent Disqus display name (or the Disqus username when there is none).

## 2026-11-30-5

Incremental to 2026-11-30-4.

### Added
- `GET /api/votes/user-votes?userId=&vote=all|up|down&from=&to=` (or `lastHours=` instead of `from`/`to`), plus `limit=` (0-200, default 50). It returns what a user upvoted and/or downvoted on comments posted in the window, at most 31 days: totals, top authors, forums, threads, a timeline, and the newest voted comments as full `Comment` objects with their `vote`. See [`docs/api/chat-user-votes.md`](../chat/docs/chat-user-votes.md).

### Changed
- **Breaking:** Chat: the `userVotes` block now holds only the parameters: `userId`, `vote`, `from`, `to`, `lastHours`, `limit`. The UI loads the data from `GET /api/votes/user-votes` with the block's `from`/`to`. The chat no longer loads votes or comments for it. Without `process`, `get_user_votes` does not reach the MCP server or the database.

## 2026-11-30-4

Incremental to 2026-11-30-3.

### Changed
- Chat: by default Claude no longer reads the vote data. `get_user_votes` has a `process` flag, like `build_comment_search`. Without it, Claude only hands the `userVotes` block to the client, and the text is one sentence about what is shown, with no numbers. The UI must show the numbers from the block. Claude reads the statistics (never the comments) only when the user asks it to analyse them or answer from the numbers ("Hány upvote-ot adott Jinks ma?", "Elemezd Jinks szavazatait"). The block is the same in both cases.

## 2026-11-30-3

Incremental to 2026-11-30-2.

### Fixed
- Chat: the `userVotes` block was sometimes missing and Claude answered in text instead. The chat now re-reads the MCP tool list every minute, so a redeployed MCP server's new tools (such as `get_user_votes`) are picked up without restarting `spect-chat`. When the structured result is missing, the block is read from the text result, and a result that cannot be read is logged.
- Chat: "X elmúlt 12 órányi upvote-ja"-style requests, and the synonyms ápvót (upvote) and dánvót (downvote), always go to `get_user_votes`. The answer text stays a short summary, because the block shows the details.

## 2026-11-30-2

Incremental to 2026-11-30-1.

### Added
- MCP `get_user_votes`: what a user upvoted and/or downvoted (`vote`: `all`, `up`, `down`) on comments posted in a window (`lastHours` or `from`/`to`, at most 31 days). It returns totals, the top authors, forums and threads, a timeline (hourly up to 48 hours, daily above that), and the voted comment IDs (`limit`, default 50, at most 200). It runs one aggregation over `comments-all` on the `comment.time` index with a minimal projection, read with a cursor and reduced into the counters.
- Chat: a `userVotes` array in the answer (and the `done` event), for "Mit upvote-olt Jinks az elmúlt 5 órában?". It holds the statistics and the voted comments as full `Comment` objects, each with its `vote` (`up` / `down`), so the UI loads nothing. Claude sees only the statistics. Type and suggested UI: [`docs/api/chat-user-votes.md`](../chat/docs/chat-user-votes.md).

## 2026-11-30-1

Incremental to 2026-11-29-3.

### Added
- Chat: conversations are stored in MongoDB (`chat-conversations` and `chat-conversation-turns` collections) after every answer, so they survive restarts and can be continued later. The `spect-chat` container now needs `MONGO_HOST` / `MONGO_PORT` and the `spect-db` network.
- Chat: a `summary` in the answer (and the `done` event): a short title of the conversation, written from the first prompt.
- Chat: `GET /api/chat/conversations` (summary, `createdAt`, `lastUsedAt`, `turnCount`, `model`; most recently used first, paged with `limit` and `before`) and `GET /api/chat/conversations/{id}` (the conversation with each question and the `ChatResponse` it got).
- Chat: `DELETE /api/chat/conversations/{id}` deletes a stored conversation. `DELETE /api/chat/{id}` now also deletes it from the database.

## 2026-11-29-3

Incremental to 2026-11-29-2.

### Added
- `User` (`GET /api/users/{id}`, the chat's `users`, and the other places that return a user) has an optional `otherNames` string array, read from the `otherNames` field of the user document. It is left out when the user has none. Use it as the name after `customName` and before the Disqus names (`lastKnownNames`).

## 2026-11-29-2

Incremental to 2026-11-29-1.

### Added
- Chat: a `forumActivities` array in the answer (and the `done` event): `{ "forumId": "preshaz-1", "days": 3 }`, for "Rajzold ki a Présház aktivitását" and "Vizualizáld a fórum aktivitását". `days` is a whole number of days, 1-7 (1 when the user named none). The chat does not load the data.
- MCP `search_forums`: finds the active watched forums by name or Disqus ID, ignoring case and accents (`présház` and `preshaz` both find Présház, `preshaz-1`). Forums whose ingestion is paused (`Deactivated`) are left out. Without a name it lists all active forums.

- MCP users (`search_users`, `get_user_details`, `get_user_last_names`) have a new `otherNames` field, a string array read from the `otherNames` of the user worker response (`null` when the worker sends none: the field may be missing).

### Changed
- A user's name is now taken from the custom name first, then from `otherNames` (the first one), and last from the names Disqus reports. `displayName` and the order of `lastKnownNames` follow this: custom name, other names, Disqus names, without repeating a name. The tool descriptions and server instructions tell Claude the same. Claude refers to a user only by that one name and does not mention the other names, unless asked for them (system prompt and MCP instructions).
- **Breaking (chat):** `ChatResponse` has the new `forumActivities` field.

### UI
- For each `forumActivities` block, call `GET /api/votes/forum-relations?forumId={forumId}&daysBack={days}` ([`docs/api/votes-forum-relations.md`](docs/api/votes-forum-relations.md)) and draw it with the existing forum relations graph.

## 2026-11-29-1

Incremental to 2026-11-28-7.

### Added
- `GET /api/comments/search-regorings-sse/{contains?}`: the search of `search-v2-sse` (`query` text query object, `texts`, `userIds`, `forumIds`, `limit`, `before`) over the regorings. No criterion streams the newest regorings of all forums. See [`docs/api/comments-search-sse.md`](docs/api/comments-search-sse.md#regoring-search).
- MCP `search_regorings` (paged, same `query` / `texts` / `userIds` / `forumIds` / `before` as `search_comments`) and `build_regoring_search` (same as `build_comment_search`, for regorings).
- Chat: a `regoringSearches` array in the answer (and the `done` event), the regoring counterpart of `commentSearches`: `{ "query": …, "userIds": [], "forumIds": [], "limit": 20 }`. Claude returns it for "Mutasd a legutóbbi regorozásokat" and similar requests, without loading the regorings; the system prompt explains it. `search_regorings`, `get_last_regorings` and `get_user_regorings` are no longer given to Claude, as for comments; to read regorings it calls `build_regoring_search` with `process: true`.

### Changed
- The search criteria rules (IDs trimmed and distinct, `query` JSON parsing, validation and normalisation, empty query, `query` + `texts` conflict) live in one class, `CommentSearchCriteria` in `SpectBackend.Core`, used by the REST API, the MCP server and the chat, for comments and regorings alike. Behaviour for comments is unchanged.
- **Breaking (chat):** `ChatResponse` has the new `regoringSearches` field.

### UI
- Open a `regoringSearches` block in the regorings view with `GET /api/comments/search-regorings-sse` and the block's parameters, as for `commentSearches`; the same textbox / query builder applies.

## 2026-11-28-7

Incremental to 2026-11-28-6.

### Changed
- `GET /api/comments/search-v2-sse` without any criterion (no `query`, `texts`, `userIds` or `forumIds`) streams the newest comments of all forums. Before, it failed: `500` up to 2026-11-28-5, `400` in 2026-11-28-6. It walks the `comment.time` index newest-first and `limit` stops it, so it stays cheap.
- An empty `query` at the top level (`{}`, `null`, `{ "and": [] }`, `{ "or": [] }`) means no text condition, so only the author and forum filters (if any) apply. Before, it was a `400`. An empty node inside another node is still an error, and a query of exclusions only still needs `userIds` or `forumIds`.
- MCP `build_comment_search` and `search_comments` accept no criterion at all and an empty `query`, with the same meaning.
- Chat: "Mutasd a legutóbbi kommenteket" returns a `commentSearches` block without criteria: `{ "query": null, "userIds": [], "forumIds": [], "limit": 20 }`. The system prompt tells Claude to send no made-up text condition for it.

### UI
- A `commentSearches` block, or a search, may have no criteria at all: run it as is (`GET /api/comments/search-v2-sse?limit=…`) and show the newest comments of all forums.
- The query builder modal may be saved empty: send no `query` (or `{}`), not an error.

## 2026-11-28-6

### Added
- Compound comment search: `GET /api/comments/search-v2-sse` takes `query`, a text query object as URL-encoded JSON. Each node has exactly one key: `{ "contains": "adó" }` (the text appears anywhere in the comment, case-insensitively, also inside a longer word; it is containment, not equality, and never a regular expression), `{ "not": node }`, `{ "and": [nodes] }` or `{ "or": [nodes] }`, nested freely. A single `contains` is a complete query. Example, "adó or járulék, but not nyugdíj": `{ "and": [ { "or": [ { "contains": "adó" }, { "contains": "járulék" } ] }, { "not": { "contains": "nyugdíj" } } ] }`. See [`docs/api/comments-search-sse.md`](docs/api/comments-search-sse.md#text-query-object).
- The query is validated and normalised before the database is queried (in `CommentTextQuery`, `SpectBackend.Core`): texts trimmed and lower-cased, `not` pushed down to the texts, nested groups flattened, duplicates removed, contradictions rejected. Limits: 20 different texts, 100 nodes, 6 levels, 2-100 characters per text. A query of exclusions only needs `userIds` or `forumIds`. An invalid query returns `400` with a plain-text reason that names the node, for example `query.and[1] must have exactly one of contains, not, and, or.`
- The `{contains}` route segment of `search-v2-sse` is optional. `texts` + `contains` work as before, but cannot be combined with `query`.
- The MCP tool `search_comments` takes the same `query` object, next to `texts`.

### Changed
- **Breaking:** the chat's `commentSearches` block is `{ query, userIds, forumIds, limit }`. `query` is the normalised text query object, or `null` when only authors or forums are listed; `contains` and `texts` are removed. Send it as `query=JSON.stringify(block.query)`.
- **Breaking:** the MCP tool `build_comment_search` takes `query` (the text query object) instead of `texts` and `matchAll`, and returns the normalised object in `query`.
- The chat's system prompt and the MCP tool descriptions and server instructions explain the query object to Claude: `contains` is containment, not equality; "és" is `and`, "vagy" and a topic's synonyms are `or`, "nincs benne" / "nélkül" is `not`. The chat validates Claude's query with the same rules and tells Claude what to fix when it is invalid.

### UI
- **Simple search keeps the textbox.** When the query is one `contains`, or one `and` / `or` of `contains` nodes only (no `not`, no nesting), show it in the existing comment search textbox: the texts as keywords, plus the AND/OR switch. When the user searches from the textbox, send it as `query` too, `{ "contains": t }` for one keyword or `{ "and" | "or": [ { "contains": t }, … ] }` for several, so keywords no longer need regular expression escaping.
- **Compound search gets a modal query builder.** Next to the textbox, add an "Összetett keresés" button that opens a modal to build any query. When the query does not fit the textbox (it has a `not` or nested groups), for example from a chat block, show a short read-only summary instead of the textbox (`(adó VAGY járulék) ÉS NEM nyugdíj`), and open the modal to edit it. In the modal:
  - The root is a group. A group has an **ÉS / VAGY** switch (`and` / `or`) and a list of rows.
  - A condition row has a **tartalmazza / nem tartalmazza** select (`{ "contains": t }` / `{ "not": { "contains": t } }`) and a text input. Say in the hint that the text may appear anywhere, also inside a word, so "auti" also finds "autista".
  - A row can be a nested group (**+ Csoport**), up to 6 levels deep. A whole group can be negated (**NEM** toggle on the group, `{ "not": group }`). Rows and groups can be deleted.
  - Show a live, human-readable preview of the query, and validate before saving: every text 2-100 characters, at most 20 different texts, no empty group, and a query of exclusions only only together with a selected user or forum. Still show the server's `400` reason if it rejects the query.
  - Saving builds the `CommentTextQuery` object and runs the search with it. A group with one row may be saved as that row; the server normalises anyway.
- Open chat `commentSearches` blocks in the same search UI: textbox for a simple query, the summary and the modal for a compound one, so the user can change the search Claude built.

## 2026-11-28-5

### Changed
- When the user asks for comments about a topic without asking Claude to examine them ("Keresd meg Jinks 5 utolsó autistázó kommentjét"), Claude expands the topic itself into up to 10 keyword stems and related words (for example `autis`, `autiz`, `aspergeres`, `spektrum`), and returns them in the `commentSearches` block with `contains: "OR"` and the user, forum and `limit` asked for. It loads no comments for this. The chat's system prompt and the `texts` description of `build_comment_search` say so.

## 2026-11-28-4

### Fixed
- Chat requests to show comments ("keresd meg Mamitron utolsó 5 kommentjét") failed and fell back to an error message. `build_comment_search` lived in the MCP tool class that needs MongoDB, so even building a query opened the database, and timed out when the database could not be reached. Without `process`, the chat now builds the `commentSearches` block itself from Claude's parameters and does not call the MCP server at all. On the MCP server the tool moved to its own class, which opens the database only when `process` is `true`.

### Deployment
- Recreate `spect-mcp` with the current `docker-compose.yaml` (`docker compose up -d --build spect-mcp`): it needs the `spect-db` network and `MONGO_HOST=spect-mongo` (since 2026-11-28-2). Without them every database tool, and `build_comment_search` with `process`, times out after 30 seconds.

## 2026-11-28-3

### Changed
- The chat no longer gives Claude the MCP tools `search_comments`, `get_last_comments` and `get_user_comments`, so it can reach comments only through `build_comment_search`. Without `process`, that tool returns only the query, which becomes a `commentSearches` block, and the UI builds the list. Before, Claude often read and processed comments although the user only asked to see them.
- MCP `build_comment_search` has a `process` flag (default `false`). Claude sets it only when the user explicitly asks it to work with the comments' content: review them ("nézd át"), say what they are about ("miről szólnak"), summarise, analyse, quote, find their context, or answer from them. Then the tool also returns the matching comments (`comments`, null otherwise), and the chat sends no `commentSearches` block for that search.
- The chat's system prompt says that "mutasd", "listázd" and "keress" requests only ask for the block, and lets Claude look up a comment's context (parents, replies, thread context) only when the user asks for it or for a processing that needs it.

## 2026-11-28-2

### Added
- Chat `commentSearches` blocks (`{ contains, texts, userIds, forumIds, limit }`) are returned when the user wants to see comments: a user's last comments, a forum's last comments, a user's comments in a forum, or comments containing keywords with an `AND`/`OR` operator. The chat does not load the comments: the UI runs `GET /api/comments/search-v2-sse/{contains}` with these parameters and shows the stream. `texts` are plain keywords; the UI escapes them, because the endpoint matches regular expressions. `ChatResponse.commentSearches` is an empty array when no comments were asked for. See [`docs/api/chat.md`](../chat/docs/chat.md#chatresponse).
- MCP tool `build_comment_search`: validates and normalises a comment search (keywords, AND/OR, authors, forums, limit) and returns only the query, never comments. The chat turns its result into a `commentSearches` block.
- `GET /api/comments/search-v2-sse/{contains}` accepts `forumIds` alone, and then streams the newest comments of those forums. Before, `userIds` or `texts` was required and a forum-only search failed. The existing `comment.time` index serves it. The MCP `search_comments` tool accepts `forumIds` alone too.

### Changed
- The chat processes comments only when the user explicitly asks for it (summarise, analyse, quote, or answer from their content, for example "Miről írt ma Jinks?"). A request to show or list comments returns a `commentSearches` block, and `comments` stays empty. The MCP tools `search_comments`, `get_last_comments` and `get_user_comments`, the MCP server instructions and the chat's system prompt say so.
- `SpectBackend.Mcp` reads MongoDB through the shared `IMongoDao` (`MongoDao` of `SpectBackend.Core`) and maps the shared Core entities (`Comment`, `SavedThread`, `WatchedForum`, `CommentChronologyView`, `MediaWithComments`). It no longer calls the Spect API over REST. The user tools still call `spect-user-worker`.
- The comment tree, chronology page and word cloud queries the API controllers built themselves moved to `MongoDaoExtensions` in `SpectBackend.Core`, so the API and the MCP server share them. API responses are unchanged.

### Deployment
- `docker-compose.yaml`: `spect-mcp` joins the `spect-db` network, gets `MONGO_HOST` / `MONGO_PORT`, and depends on `spect-mongo` instead of `spect-api`. `SPECT_API_URL` is removed from it. Its image now builds `SpectBackend.Core` too. `spect-mcp` ensures the same MongoDB indexes as `spect-api` when the database is first used.

## 2026-11-28-1

### Changed
- The chat runs on Claude Haiku 5.5 by default (`CHAT_MODEL` default `claude-haiku-5-5`) at `medium` effort (`CHAT_EFFORT`).
- The chat caches its prompt: the tools and system prompt with a 1-hour TTL, and the conversation so far with a 5-minute TTL, so each model call re-reads only the new messages. Every model call logs its input, cache read, cache write and output tokens.
- The chat's system prompt asks Claude to make independent tool calls in parallel, not to repeat lookups, and to call `format_date` and `show_results` in the same step, so answers need fewer model calls.

### Deployment
- `CHAT_SERVER_FALLBACK` is ignored for Claude Haiku models, which have no server-side refusal fallback.
- `docker-compose.yaml`: `spect-chat` calls the Claude API directly with `ANTHROPIC_API_KEY` from the host environment (or `.env`). The Bifrost gateway settings are kept as comments; to go back, uncomment them, use the Bedrock model ID `us.anthropic.claude-haiku-5-5` and remove `ANTHROPIC_API_KEY`.

## 2026-11-27-2

### Added
- Chat `heatmaps` blocks (`{ userId, label }`, exactly one of the two set) are returned when the user asks for an activity heatmap (hőtérkép) of a user or of every user with a label. The chat does not load the data: the UI loads `GET /api/heatmap/user/{userId}` or `GET /api/heatmap/label/{label}` with the viewer's `ianaTimeZoneId` and renders it with the existing heatmap component. `ChatResponse.heatmaps` is an empty array when no heatmap was asked for. See [`docs/api/chat.md`](../chat/docs/chat.md#chatresponse).
- Chat `userImages` blocks (`{ userId, limit, imageKind, forumId }`) are returned when the user asks for someone's pictures, for example "Mutasd Jinks utolsó 5 GIF-jét". The chat does not load the pictures: the UI calls `GET /api/media/by-user/{userId}` with these query parameters (`MediaDataService.getSavedMediaByUserId`) and shows the returned `Media[]` as the media gallery does. `limit` is 12 when the user named no number, `imageKind` is `ALL`, `STATIC` or `ANIMATED`, and `forumId` is `null` for all forums.

### Changed
- "Who is …?" questions in the chat ("Kicsoda Mr.Jinks?") look the user up and return their cadre sheet: a `cadreSheets` block and the user in `users`, with a short introduction in `text`. When the name matches several users, the chat asks back.
- The chat's system prompt lets Claude look up a comment's context (parents, replies, surrounding thread comments, images) when it matters for the answer.

### Removed
- **Breaking:** the chat's `media` block (`Media[]`, added in 2026-11-27-1) is replaced by `userImages`. Clients that read `ChatResponse.media` must read `userImages` and load the pictures themselves.
- The `get_user_images` MCP tool. The chat no longer loads a user's pictures. `get_comment_images` and the `images` of comments are unchanged.

## 2026-11-27-1

### Added
- `SpectBackend.Chat` service (`spect-chat` in `docker-compose.yaml`, port `5040`). `POST /api/chat` answers a question about SPECT data with Claude, which looks the data up with the SPECT MCP tools. The answer streams as Server-Sent Events (`conversation`, `text`, `tool`, then `done` or `error`) with `Accept: text/event-stream`, or comes back as one JSON `ChatResponse`. `DELETE /api/chat/{conversationId}` forgets a conversation. See [`docs/api/chat.md`](../chat/docs/chat.md).
- `ChatResponse` returns the Markdown `text` and these blocks, in the shapes the UI already uses: `users` (`User`, as `GET /api/users/{userId}`), `comments` (`Comment`, as `GET /api/comments/{commentId}`), `threads` (`Thread`), `media` (`Media`, as `GET /api/media/by-user/{userId}`), `cadreSheets` (`{ userId }`) and `wordClouds` (`{ userId, days, hungarianStem }`). Every list is an array, empty when there is nothing to show.
- `media` blocks carry picture details only, never image data: the UI loads the pictures by `name`, `path` and `version` as the media gallery does.
- `cadreSheets` blocks are returned when the user asks for someone's cadre sheet (káderlap); the UI shows the cadre sheet of each `userId`, as `/cadre-sheet/{userId}`.
- `wordClouds` blocks (`{ userId, days, hungarianStem }`) are returned when the user asks for someone's word cloud (szófelhő). The chat does not compute it and Claude no longer gets the `get_word_cloud` tool: the UI loads the words from `GET /api/comments/by-user/{userId}/word-cloud` with these parameters and renders them as the cadre sheet does. `days` is `null` when the user named no period.
- Chat answers in Hungarian call regorings "regorozás", cadre sheets "káderlap" and word clouds "szófelhő".
- `text` events carry only the answer. Progress notes Claude writes before tool calls are not streamed and are not part of `ChatResponse.text`. A short answer (up to 400 characters) arrives in one `text` event when it is complete; a longer one streams.
- `GET /api/threads/by-forum/{forumId}` returns the newest threads of one forum by `created` descending, with `limit` (1-200, default 20) and a `before` cursor for paging. It uses the existing `created` index; no index is added. See [`docs/api/threads.md`](docs/api/threads.md#get-apithreadsby-forumforumid).
- MCP tools `get_user_images` (a user's most recently posted pictures, details only, filterable by kind and forum) and `get_forum_threads` (the newest threads of a forum). The chat uses them for the `media` and `threads` blocks.

### Deployment
- `docker-compose.yaml`: new `spect-chat` service. It reaches Claude through the Bifrost gateway (`ANTHROPIC_BASE_URL`, which must end in `/anthropic`, and `ANTHROPIC_AUTH_TOKEN`), and is configured with `CHAT_MODEL`, `CHAT_MAX_TOKENS`, `CHAT_EFFORT`, `CHAT_SERVER_FALLBACK` and the mounted `system-prompt.md`.
- `spect-ui` must route `/api/chat` to `spect-chat:5040` before its general `/api/*` route, with `flush_interval -1` so answers stream. See the Routing section of [`docs/api/chat.md`](../chat/docs/chat.md#routing).

## 2026-11-26-1

### Added
- `GET /api/container-metrics/history?hours=N` returns the last N hours (1-168, default 1) of container metrics collected by `spect-container-monitor`, grouped as `services[] -> replicas[] -> points[]` by `serviceName` and `replicaIndex`. Optional `serviceName` filters to one service; optional `resolutionSeconds` (min 30) sets the bucket size. See [`docs/api/container-metrics-history.md`](docs/api/container-metrics-history.md).
- The history is down-sampled inside MongoDB (one aggregation, served by the existing `collectedAt` indexes), so each replica returns at most about 500 points by default: gauges (CPU, memory) are averaged per bucket, cumulative counters (network, block I/O) take the last sample of the bucket. Responses are cacheable for 15 s.

## 2026-11-25-2

### Added
- `SpectBackend.ContainerMonitor` service (`spect-container-monitor` in `docker-compose.yaml`). It polls every running Docker container for CPU, memory, network and block I/O metrics via the Tecnativa read-only Docker socket proxy (`spect-docker-proxy`), writes each sample to the `container_metrics` MongoDB collection and publishes it to the `spect-container-metrics` Kafka topic. Collection interval is configurable via `COLLECTION_INTERVAL_SECONDS` (default 30 s).
- `spect-docker-proxy` service (`tecnativa/docker-socket-proxy`) exposes the Docker daemon read-only (`CONTAINERS: 1`, `POST: 0`) on the isolated `spect-docker` bridge network. Only the container monitor can reach it.
- `spect-docker` Docker bridge network isolating Docker socket access from the application networks.
- `container_metrics` MongoDB collection with indexes on `collectedAt` (descending) and `(serviceName, collectedAt)` for time-range and per-service queries.
- `replicaIndex` (integer) field on each metric document records the 1-based `com.docker.compose.container-number` of the monitored container. Services with multiple replicas produce separate documents per replica, identifiable by `(serviceName, replicaIndex)`. The Kafka message key is `{serviceName}/{replicaIndex}`, keeping all metrics for the same replica on the same partition. See [`docs/api/container-metrics.md`](docs/api/container-metrics.md) for the full consumer reference.

## 2026-11-25-1

### Added
- `SpectBackend.Reactor` service (`spect-comment-reactor` in `docker-compose.yaml`). It consumes the `comments` Kafka topic, which the processor publishes after a comment is saved, in its own consumer group (`spect-comment-reactor`). For each comment it reports flagbotted users' comments with every robot, upvotes comments containing a vertical "ész" as the Regor user, and sends the regoring push notification. A failing reaction is logged and does not block the others.
- `SpectBackend.Reactor` service (`spect-comment-reactor` in `docker-compose.yaml`). It consumes the `comments` Kafka topic, which the processor publishes after a comment is saved, in its own consumer group (`spect-comment-reactor`). For each comment it reports flagbotted users' comments with every robot, upvotes comments containing a vertical "ész" as the Regor user, and sends the regoring push notification. A failing reaction is logged and does not block the others.
- `spect-user-worker` publishes `flagbot:{userId}` or `unflagbot:{userId}` on the Redis channel `spect:flagbot-changed` after `PUT /users/{userId}/flagbot` and `DELETE /users/{userId}/unflagbot`. The API proxies `/api/users/{userId}/flagbot`, `/api/users/{userId}/unflagbot` and `/api/robots` to it. Every reactor replica reloads its flagbotted users and robots on that message, on Redis reconnect, and every 10 minutes. A failed publish does not fail the request.
- `KAFKA_COMMENTS_MIN_PARTITIONS` on the reactor raises the `comments` topic to at least that many partitions at startup (default `2` in `docker-compose.yaml`, `0` leaves the topic untouched). Reactor replicas share the topic's partitions, so run no more replicas than partitions.

### Changed
- The reactor loads flagbotted user IDs from `GET /users/flagbotted` and robots from `GET /robots` on `spect-user-worker` (`USER_WORKER_URL`, `http://spect-user-worker:6525` in `docker-compose.yaml`) instead of MongoDB, and waits for the user worker to be healthy. If a reload fails, it keeps the previous list and retries after 10 seconds. Firebase registrations and watched forums are still read from MongoDB.
- `GET /api/users/flagbotted` now returns the user worker's response unchanged: `string[]` of user IDs instead of `User[]`. Clients that read user objects from it must be updated.
- The API's `/api/robots` routes and flagbot routes are forwarded to `spect-user-worker`. The API no longer publishes to Redis and no longer writes the `flagbot` field or `robots` collection itself. `DisqusWriteService` still reads robots from MongoDB.
- `SpectBackend.Processor` no longer reports, upvotes or sends push notifications, and no longer needs the Firebase credentials (`CREDENTIALS_DIR`, `/creds`). It still saves regorings and publishes them to the `regorings` topic.
- `KafkaMessagingService` and the reactor share one set of JSON options (`KafkaJson.Options`).

### Deployment
- `docker-compose.yaml`: the reactor gets `USER_WORKER_URL=http://spect-user-worker:6525` and waits for `spect-user-worker` to start, so it can reach the user worker. The processor no longer has these, and its `spect-user-worker` dependency is removed.
- `docker-compose.yaml`: `spect-comment-broker` gets `LIVE_STREAM_MAX_THREADS=500`, `OUTDATED_USERS_CRON=30 11,23 * * *` and `USER_WORKER_URL=http://spect-user-worker:6525`.
- `docker-compose.yaml`: `spect-ui` no longer depends on `spect-api` and `spect-comment-broker`. Its health check calls `/healthz` every 15 seconds with a 3-second timeout, and `/regor/spect-images` is mounted read-only at `/spect-media`.


## 2026-11-23-3

### Changed
- The per-user compound index on `comments-all` is now `{ comment.author.userId: 1, comment.time: -1, comment.disqusId: -1 }`, created at startup. It serves the `(time, disqusId)` sort of the per-user queries, so MongoDB stops after `limit` matches instead of reading and sorting the user's whole history. The earlier `{ comment.author.userId: 1, comment.time: -1 }` index is no longer created or hinted. It can be dropped on servers where it exists.
- Per-user queries that filter by author and time hint this index: `GET /api/comments/last-by-user-sse/{userId}`, `GET /api/comments/by-user/{userId}/hour`, the word cloud, the time-windowed `GetLastCommentsForUserAsync(cancellationToken, userId, timeSpan)`, and `GET /api/comments/search-v2-sse/{contains}` with `userIds`. Results are unchanged. These queries fail if the index is missing; the application creates it at startup, but the first build on a large collection can take a long time.

## 2026-11-23-2

### Added
- Saved searches: `GET`/`POST /api/saved-searches`, `DELETE /api/saved-searches/{id}` and `POST /api/saved-searches/{id}/uses`, backed by the `saved_searches` collection. Duplicate queries are detected with a unique `queryHash`. See [`docs/api/saved-searches.md`](docs/api/saved-searches.md).

### Deployment
- Run the `mongosh` setup script in [`docs/api/saved-searches.md`](docs/api/saved-searches.md) once before deploying. The application does not create the collection, its validator or its indexes.

## 2026-11-23-1

### Added
- `comments-all` single-field index `{ comment.author.userId: 1 }`, created at startup. The per-user queries hint it by exact key shape. The existing compound and time indexes are unchanged. The `{ comment.disqusId: 1 }` index already exists on the server with different options, so the code does not manage it.
- `GET /api/comments/search-v2-sse/{contains}` takes a `before` keyset cursor, the same kind as `last-by-user-sse`. Results are ordered by `comment.time` then `comment.disqusId`, both descending, and a page continues after the cursor of its last comment. A malformed `before` returns 400. See [`docs/api/comments-search-sse.md`](docs/api/comments-search-sse.md).
- `GET /api/comments/search-v2-sse/{contains}` with `userIds` hints the compound `{ comment.author.userId: 1, comment.time: -1 }` index instead of the single-field one, so MongoDB reads only those users' comments.

### Removed
- `offset` query parameter on `GET /api/comments/search-v2-sse/{contains}` and `SearchCommentsCursored`. Skip-based paging re-reads the skipped matches on every page. Use `before` instead. Requests that still send `offset` ignore it.

## 2026-11-18-1

### Removed
- `RedisCacheClient` (the `USER_WORKER_URL` REST client for user search and user data) and its `IRedisCacheClient` registrations in the API and Processor. `UserController` no longer takes it. The `USER_WORKER_URL` and `REDIS_WORKER_URL` variables and the `spect-user-worker` dependency are removed from the API and Processor in `docker-compose.yaml`. The Redis DTOs and the `IsSuccessfulAndHasData` helper are removed with it.

## 2026-11-17-2

### Added
- `GET /api/comments/by-user/{userId}/word-cloud?days=7&hungarianStem=false` returns a JSON object mapping each word to its count across the user's comments in the last `days` days (UTC, clamped to 1-30, default 7). It uses the same windowed query and `{ comment.time: -1 }` hint as `last-by-user-sse`, projects only `comment.message.raw`, and streams in batches of 1000. Words are lowercased, URLs and HTML entities are removed, and words shorter than 3 letters are skipped. `hungarianStem=true` removes Hungarian inflectional endings with a conservative suffix list, so `házak` and `házakban` both count as `ház`, and `katonák` and `katona` both count as `katona`. See [`docs/api/comments-word-cloud.md`](docs/api/comments-word-cloud.md).### Changed
- `IMongoDao.GetLastCommentsForUserCursorAsync` builds its filter, sort and hint in a shared helper, which the word cloud also uses. Its behaviour is unchanged.

## 2026-11-17-1

### Added
- `GET /api/comments/by-user/{userId}/hour?date=yyyy-MM-dd&hour=0-23` returns the user's comments posted within one specific hour (UTC), `[hour:00:00, hour+1:00:00)`, newest first, as a JSON array. An empty array means none. Both `date` and `hour` are required; a missing or invalid value returns 400. The query hints `{ comment.time: -1 }`: MongoDB range-scans that hour of comments across all users, filters by `comment.author.userId` and needs no sort. The query fails if that index is missing; the application creates it at startup.

### Changed
- `GET /api/comments/last-by-user-sse/{userId}` is always time-windowed now. It returns the user's comments from the last `days` days (optional query parameter, default 7, clamped to 1-30), newest first, paged by keyset with `before` as before. The query filters `comment.time >= now (UTC) - days` and hints `{ comment.time: -1 }`, so MongoDB range-scans the window instead of the user's full history. A malformed `before` still returns 400.

## 2026-11-16-1

### Changed
- `GET /api/comments/last-by-user-sse/{userId}` streams the user's full history, newest first, with no `limit`. It is paged by keyset: pass `before` (the `before` value from the last comment you received) to continue after it. The client closes the stream when it has enough. The `limit` parameter is removed. The query hints the existing `comments-all` index `{ comment.author.userId: 1 }`, as before, and sorts in memory with `AllowDiskUse`. No index was added. A malformed `before` returns 400.
- `GET /api/comments/last-by-user/{userId}` (and `GetLastCommentsForUserAsync(userId)`) now hints `{ comment.author.userId: 1 }` with `AllowDiskUse`, the same as `last-by-user-sse`. MongoDB reads only that user's comments instead of possibly walking `{ comment.time: -1 }` across the collection. Results are unchanged. The query fails if that index is missing.
- `GET /api/comments/last-by-user-sse/{userId}` is described under 2026-11-17-1.
- The time-windowed overload `GetLastCommentsForUserAsync(cancellationToken, userId, timeSpan)` is not hinted. For short windows the planner can choose the time index, and no index covers both the user and time.
- `GET /api/comments/search-v2-sse/{contains}` now hints the `comments-all` index it uses, so the query plan no longer depends on the planner's choice. Results are the same as before.
  - With `userIds`: hints `{ comment.author.userId: 1 }`. MongoDB reads only those users' comments, applies the text and forum filters, then sorts by `comment.time` descending. `AllowDiskUse` is set. The query fails if that index is missing; it is not created by the application.
  - Without `userIds` (text search only): hints `{ comment.time: -1 }`. MongoDB walks comments newest-first and stops once `limit` matches are found, with no blocking sort.

## 2026-11-15-1

### Changed
- The outdated-users snapshot schema is now `UserBackfillRun` and is stored in the `user_backfill_runs` collection (previously `outdated_users_snapshots`). The `/api/outdated-users-snapshots` endpoints keep their paths and return the same fields, with these differences:
  - `status` accepts `pending`, `counting`, `in_progress`, `completed`, `failed` or `cancelled`. Query validation for `status` on both list endpoints uses the same set.
  - `totalUsers` is `null` while the run is counting. The Highcharts `Total users` and `Progress (%)` points are `null` in that case.
  - New fields `updatedUsers` and `failedUsers` (both integers, default `0`).
  - `snapshotId` is required and unique. `jobId` is not unique.
  - New field `runTimeSec`: seconds from `createdAt` to `completedAt`, rounded to one decimal. It is `null` until the run completes. It is computed on read and not stored.
  - The Highcharts response adds a `Run time (sec)` series. Each series has a `series` field from the `UserBackfillSeries` enum for clients to key on, and a `name` for display. The enum values are `TotalUsers` (`Total users`), `ProcessedUsers` (`Processed users`), `ProgressPercent` (`Progress (%)`) and `RunTimeSec` (`Run time (sec)`).
- The `user_backfill_runs` collection gets the same four indexes as before at API startup.

### Migration
- Existing data is not migrated automatically. Rename the collection with `db.outdated_users_snapshots.renameCollection('user_backfill_runs')` and set `updatedUsers` and `failedUsers` to `0` on documents that lack them. The `backfill_progress` collection is not used by this version and can be dropped.
- Stop the API before running the migration. An API running this version creates an empty `user_backfill_runs` collection at startup, which the rename then cannot replace.

## 2026-11-11-1

### Added
- `GET /api/outdated-users-snapshots` lists outdated-user snapshots, newest first (`createdAt` descending). Query parameters, all optional:
  - `status`: one of `pending`, `in_progress`, `completed`, `failed`. Any other value returns 400.
  - `jobId`: exact match on the job that created the snapshot.
  - `limit`: default 50, 1–200. Any other value returns 400.
  - `offset`: default 0, must be 0 or greater. Returns 400 otherwise.
  - Response: a JSON array of snapshot objects (see the shape below). An empty array means no snapshot matches.
- `GET /api/outdated-users-snapshots/{snapshotId}` returns one snapshot. Returns 404 for an unknown `snapshotId`.
- Snapshot object fields: `snapshotId`, `jobId`, `status`, `createdAt`, `completedAt` (omitted until the job finishes), `checkHours`, `totalUsers`, `processedUsers`, `queryFilters` (omitted when not set), `error` (omitted unless the job failed), `updatedAt`.
 - The `userIds` list is not part of the response and is never loaded from MongoDB. Use `totalUsers` and `processedUsers` for progress.- The `outdated_users_snapshots` collection gets four indexes at API startup: unique `{ snapshotId: 1 }`, `{ status: 1, createdAt: -1 }`, `{ jobId: 1, status: 1 }` and `{ status: 1, completedAt: 1 }`. All are compatible with MongoDB 4.4.
- `GET /api/outdated-users-snapshots/highcharts` returns Highcharts-ready series for the same snapshots. Query parameters, all optional: `status` and `jobId` as above, and `limit` (default 50, 1–200, 400 otherwise). It returns the newest `limit` snapshots, ordered by `createdAt` ascending. Response:
  - `series`: three series, each with `name` and `data`. The series are `Total users`, `Processed users` and `Progress (%)`. `Progress (%)` is `processedUsers / totalUsers * 100`, rounded to one decimal, and is `0` when `totalUsers` is `0`.
  - Each point in `data` is `{ x, y, snapshotId, status }`. `x` is the snapshot's `createdAt` in epoch milliseconds, for a datetime x-axis. `y` is the metric value. `snapshotId` and `status` can be used in tooltips.
  - Example: `Highcharts.chart('container', { xAxis: { type: 'datetime' }, series: response.series })`.
### Notes
- These endpoints are read-only. Nothing in this repository writes to `outdated_users_snapshots` yet, so the endpoints return empty results until a writer populates the collection.

## 2026-11-10-1

### Changed
- `GET /api/comments/last-by-user-sse/{userId}` is a direct query now. It filters `comments-all` on `comment.author.userId`, sorts by `comment.time` descending and applies `limit` (default 100, `0` for no limit). It no longer goes through the general comment search. The emitted comments are the same as before.
- The query hints the `comments-all` index `{ comment.author.userId: 1 }`, so MongoDB reads only that user's comments and never walks the `{ comment.time: -1 }` index across the whole collection. The query fails if that index is missing. It is not created by the application, so it must exist in every environment. `AllowDiskUse` is set so the sort can spill to disk for users with very large histories.
- The first comment of the stream now arrives only after MongoDB has read all of that user's comments, because the sort is blocking. Results are still streamed one at a time.
- New `IMongoDao.GetLastCommentsForUserCursorAsync(cancellationToken, userId, limit)` returns the streaming cursor for that query.

## 2026-11-07-1

### Removed
- The `comments-ttl` and `threads-ttl` collections are no longer written or read. All comment and thread reads and writes use `comments-all` and `threads`. `SaveCommentAsync`, `SetCommentImagesAsync` and the vote update no longer write a TTL copy. `SaveThreadAsync`, `UpdateThreadLastPushAsync` and `IncrementThreadStatsAsync` no longer write a TTL copy. `GetRecentCommentsAsync`, `GetLastCommentsForUserAsync` and the comment search read from `comments-all`.
- `CommentsDataSource` enum. `IMongoDao.SearchCommentsCursored` no longer takes a data-source parameter. The search endpoints run one query on `comments-all` instead of racing a TTL query against a permanent one.
- `IMongoDao.GetThreadTtlAsync`. `DisqusEnricher.UpdateThreadData` checks for an existing thread with `GetThreadAsync` instead.

### Changed
- `DisqusEnricher.UpdateThreadData` no longer re-saves a thread once it is in `threads`. Previously, a thread that had expired from `threads-ttl` was re-saved on its next incoming message, which refreshed its metadata. Thread metadata is now written only when the thread is first seen. The stats reset described in the previous `threads.md` known edge can no longer happen.

### Notes
- Existing documents in `comments-ttl` and `threads-ttl` are not deleted. Drop the collections manually once they are no longer needed.
- Per-user queries (`GetLastCommentsForUserAsync`, `last-by-user` and `last-by-user-sse`) now scan the full `comments-all` history, and `comments-all` has no index on `comment.author.userId`. The no-time overload returns every comment a user has ever written.

## 2026-11-06-2

### Fixed
- `GET /api/threads/chronology/{threadId}` no longer fails mid-response (`ERR_INCOMPLETE_CHUNKED_ENCODING`) for threads with deep reply chains. The JSON serializer's default nesting limit of 64 was hit at roughly 30 reply levels, after the response had started. The MVC `MaxDepth` is now 512, which supports about 250 reply levels.

## 2026-11-06-1

### Changed
- Converted images are linked onto every saved comment, not only regorings. Each comment's `images` array in `comments-all`, `comments-ttl` and `regorings` holds the same full `MediaWithComments` objects, as regorings did before. The method is now `SetCommentImagesAsync`. Images are written after conversion, so they appear on the comment only once conversion has finished.

## 2026-11-04-1

### Added
- `GET /api/threads/chronology/{threadId}` now pages root comments. New query parameters: `limit` (default 50, 1–200) and `cursor` (opaque token from the previous response's `nextCursor`). The response gains `nextCursor`, which is `null` on the last page. Contract: [`docs/api/chronology.md`](docs/api/chronology.md).
- `comments-all` compound index `{ thread.threadId: 1, p: 1, comment.time: -1, comment.disqusId: -1 }`, used by the chronology page query and reply lookup. Compatible with MongoDB 4.4.
- `comments-all` descending index `{ comment.time: -1 }` for newest-first sorts and time-range filters across all threads.

### Changed
- **Breaking:** the chronology response is one page of root comments with their full reply trees, not the whole thread. Clients must follow `nextCursor` to read the rest. Requests with an invalid `limit` or `cursor` return 400.
- The chronology is read from the `comments-all` collection through a MongoDB aggregation (`$match`, `$sort`, `$limit`, `$graphLookup`) instead of loading every thread comment into memory. `comments-ttl` is no longer read for chronology or the txt export.
- `participatedUsers` is computed with a MongoDB `$group` over the thread's comments in the thread's time window. It is returned on the first page only (no `cursor`) and is `null` on later pages. It counts every thread comment, including replies whose parent is missing, which the previous in-memory tree dropped.
- `GET /api/threads/chronology/{threadId}/txt` still exports the full thread, unpaginated, but reads from `comments-all`.

### Notes
- The `comments-all` index is created with `CreateOne` at startup of the API and the Processor. On a large collection the first build can take a long time and adds write load, so plan the rollout.
- Each page is bounded by the `limit` on root comments, not by reply count. A single root with a very large reply tree is limited by MongoDB's 16 MB document size and the 100 MB memory limit of `$graphLookup`.

## 2026.11-2

### Added
- Per-thread activity statistics in 10-minute buckets, stored on the thread document itself (`threads` and `threads-ttl`, field `st`). Every incoming comment increments the bucket's comment count (`c`) at the comment's time; every cast vote (up or down, not retractions) increments the vote count (`v`) at ingestion time. Buckets are keyed by their UTC start, e.g. `2026-11-01T14:10Z`, and are written with a single atomic `$inc` upsert into the embedded map, so concurrent comments and votes never overwrite each other. MongoDB 4.4 compatible; no new collection or index.
- `GET /api/threads/{threadId}/stats?hours={n}`: returns the thread's buckets as a time-ordered list of `{ bucket, comments, votes }`. `hours` is optional and limits the result to buckets starting within the last `n` hours. Returns 404 for an unknown thread.
- Thread search keys: each thread stores `sk`, the distinct lowercase 3-character substrings of its title and slug (`threads` and `threads-ttl`, not serialized to JSON). A multikey index on `sk` (MongoDB 4.4 compatible) lets plain-text thread searches of at least 3 characters narrow candidates before the existing regex runs. Searches with regex syntax, or shorter than 3 characters, use the regex only.
- API contracts for the Threads changes (thread object, `search/stream` SSE frames, `{threadId}/stats`) are documented in [`docs/api/threads.md`](docs/api/threads.md).

### Changed
- Thread list and search endpoints (`GET /api/threads`, `/today`, `/search`, `/search/stream`) exclude the stats map via projection, so their payloads are unchanged. The raw map is never serialized to JSON; use the stats endpoint.
- `GET /api/threads/search/stream` now uses a Mongo batch size of 1, so each match is emitted as soon as it is found instead of after a full batch.
- Filtered thread lists (`GET /api/threads?search=` and `GET /api/threads/today?search=`) are sorted by `created` descending instead of `commentCount` descending. This matches the main search endpoints and lets MongoDB use the `threads` `created` index for both the time range and the sort, instead of sorting every match in memory.
- Thread search (`/api/threads/search`, `/search/stream`, and the filtered lists) adds an indexed `sk` trigram prefilter ahead of the unchanged regex, so results are the same but MongoDB examines far fewer documents. The prefilter is used only after the startup backfill of `sk` for existing threads completes in the API process; until then, searches use the regex alone.
- Forum statistics are read from and written to the `statistics` collection only.
- `statistics` collection: added a descending index on `time`, used by the forum statistics time-range query. Compatible with MongoDB 4.4.

### Notes
- Stats only start accumulating from deployment; existing threads have no history. Buckets are only written for threads that already exist in `threads` (`IsUpsert = false`), matching how `commentCount` is maintained.
- The `sk` backfill runs once at each API startup over threads missing `sk` (batches of 500, idempotent). Threads saved by a Processor still running code from before this change will lack `sk` until the next API restart; restart the API after rolling out the Processor.

## 2026.11-1

### Added
- `GET /api/threads/search/stream?searchString={text}&limit={n}`: Server-Sent Events (SSE) variant of `GET /api/threads/search`. Each matching thread is sent as a `data:` line containing the same JSON object the regular endpoint returns, ordered by `Created` descending. The stream ends with `event: done`. Contract: [`docs/api/threads.md`](docs/api/threads.md). See the UI instructions in `spect-ui/docs/thread-search-stream.md`.

### Changed
- `threads` collection: added a descending index on `Created`, used by thread search sorting. Compatible with MongoDB 4.4.
- `ThreadsController` now derives from `Controller`.
- Thread search filter logic is shared between the regular and streaming search methods.
