# Chat — Claude over the SPECT data

`POST /api/chat` answers a question about SPECT data in natural language. Claude looks the data up with the SPECT
MCP tools. The answer comes back as Markdown text, plus blocks for the users, comments, threads and pictures it refers
to, in the same shapes the rest of the API returns, and cadre sheet and word cloud blocks when the user asked for
one. The UI builds cadre sheets and word clouds itself from the parameters in the block. The answer can stream token by token as Server-Sent Events, or come back as one
JSON response.

The endpoint is served by the `spect-chat` service (port `5040`), not by `spect-api`. See [Routing](#routing).

---

## Request

`POST /api/chat`, `Content-Type: application/json`

| Field            | Type   | Required | Description |
|------------------|--------|----------|-------------|
| `message`        | string | yes      | The user's question. Must not be empty. |
| `conversationId` | string | no       | The `conversationId` from an earlier answer, to ask a follow-up in the same conversation. Omit it to start a new conversation. |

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
data: {"conversationId":"0aa1…","text":"Kovács Péter ma három kommentet írt…","users":[…],"comments":[…],"threads":[…],"media":[…],"cadreSheets":[…],"wordClouds":[…],"stopReason":"end_turn"}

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

These are the tool names that can appear in `tool` events, with suggested progress labels:

| `name` | Label |
|--------|-------|
| `search_users`, `get_user_details`, `get_user_last_names` | Looking up users |
| `get_user_comments`, `get_last_comments`, `get_comment_count`, `search_comments` | Searching comments |
| `get_comment_parents`, `get_comment_replies`, `get_comment_thread_context` | Reading the discussion |
| `get_comment_images` | Looking at images |
| `get_user_images` | Looking up pictures |
| `get_last_threads`, `get_threads_today`, `search_threads`, `get_forum_threads`, `get_thread_comments`, `get_thread_stats` | Looking at threads |
| `get_last_regorings`, `get_user_regorings` | Looking up regorozások |
| `get_recent_user_activity`, `get_watched_forum`, `get_watched_forums` | Checking activity |
| `format_date` | Formatting dates |

New tools can be added to the MCP server at any time, so fall back to a generic label ("Working…") for names not in
this table. The internal `show_results` tool never appears in `tool` events, and neither does `get_word_cloud`:
the chat does not compute word clouds, it returns a [word cloud block](#chatresponse) instead.

---

## JSON response

Without `Accept: text/event-stream`, the response is `200 OK` with one [`ChatResponse`](#chatresponse). It is the
same object as the payload of the `done` event.

---

## `ChatResponse`

```ts
import { Comment } from '@app/types/comment.type';
import { Media } from '@app/types/media.type';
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
   /** Pictures to show, most relevant first. Only the details: the UI loads the images itself. */
   media: Media[];
   /** Cadre sheets the user asked for. Open or embed the cadre sheet of each user. */
   cadreSheets: CadreSheetBlock[];
   /** Word clouds the user asked for. Build and show each one, the chat does not compute them. */
   wordClouds: WordCloudBlock[];
   /** Why the answer ended. See the table below. */
   stopReason: 'end_turn' | 'max_tokens' | 'refusal' | 'tool_use' | string | null;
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
```

- **`text`** is Markdown: headings, lists, bold and tables. Render it as Markdown, and sanitise the HTML, because the
  text can quote comment content. It is in the language of the user's message.
- **`users`, `comments`, `threads`, `media`, `cadreSheets`, `wordClouds`** are the blocks Claude chose to show next to its answer.
  They use the existing UI types, so render them with the existing components, below or beside the text. The text
  refers to them by name or title and does not repeat their details. Every list can be empty, for example when the
  answer is a count or a general summary; a turn without blocks returns empty arrays, never `null`.
  - `users` are the same objects `GET /api/users/{userId}` returns, without `hourlyStatistics`,
    `activityByForum` and `benchmarkHistory` (those are `null`).
  - `comments` are the same objects `GET /api/comments/{commentId}` returns, including `images` and `votesData`.
  - `threads` match the `Thread` type, with `lastPush` added. `signedLink` and `message` are always `null`.
    `created`, `lastPush` and `commentCount` are empty (default date, `0`) when the thread was only seen as the
    thread of a comment.
  - `media` are the same objects `GET /api/media/by-user/{userId}` returns (the `Media` type). The chat never sends
    image data: load and show each picture from its `name`, `path` and `version` exactly as the media gallery does,
    for example as a thumbnail grid that opens the full picture. Claude cannot see these pictures, so the text only
    describes their details (when and where they were posted), not their content. Pictures come from the
    `get_user_images` tool, so `media` is filled when the user asks for someone's pictures.
  - `cadreSheets` are filled when the user asks for someone's cadre sheet (káderlap), for example "Mutasd Kovács
    Péter káderlapját". Each block only carries the `userId`: show that user's cadre sheet, for example by opening
    `/cadre-sheet/{userId}` or embedding the cadre sheet component. When a name matches several users, Claude asks
    back instead of sending a block. Usually there is one block; show each when there are more.
  - `wordClouds` are filled when the user asks for someone's word cloud (szófelhő), for example "Mutasd Kovács Péter
    szófelhőjét az elmúlt két hétből". The chat does not count the words: load them with
    `GET /api/comments/by-user/{userId}/word-cloud?days={days}&hungarianStem={hungarianStem}`, the call the cadre
    sheet word cloud makes, and render them with the same component. When `days` is `null`, use the component's
    default window. The text only says whose word cloud is shown and for which period, never which words are in it.
    There is at most one block per user.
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
- **Always use the `conversationId` from the latest response.** If the server does not know the ID you send (it
  restarted, or the conversation was idle for more than 6 hours), it starts a new conversation and returns a new ID,
  without an error. The answer then has no memory of the earlier messages.
- Conversations live only in the server's memory. They are not saved and cannot be listed or reloaded. If the chat
  history needs to survive a page reload, keep the messages on the client.
- One conversation runs one turn at a time. A second message sent while an answer is still streaming waits until the
  first one finishes. Disable the send button while an answer is running.
- To start over, drop the `conversationId`, and optionally delete the old conversation:

### `DELETE /api/chat/{conversationId}`

Forgets a conversation. Returns `204 No Content`, or `404 Not Found` when the ID is unknown.

---

## Errors

| Status | When | Body |
|--------|------|------|
| `400 Bad Request` | `message` is missing or empty. | `{ "error": "message must not be empty." }` |
| `502 Bad Gateway` | JSON mode only: Claude, the MCP server or the Spect API failed. | `{ "error": "<message for the user>" }` |

In streaming mode, failures after the stream has started arrive as an `error` event, with status `200`. Possible
messages:

- "Claude is rate limited right now. Try again in a minute."
- "Claude is temporarily unavailable. Try again shortly."
- "The Claude API rejected the request: …"
- "A backend service (Claude API, MCP server or Spect API) could not be reached."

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
            // render event.response.users / comments / threads as cards, media as a picture grid
            for (const sheet of event.response.cadreSheets) {
               // for example: this.router.navigate(['/cadre-sheet', sheet.userId]), or show a "Open cadre sheet" button
            }
            for (const cloud of event.response.wordClouds) {
               // for example: getWordCloudByUser(cloud.userId, cloud.days ?? defaultDays, cloud.hungarianStem)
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

To run the chat locally, start `SpectBackend.Mcp` (port `5030`) and `SpectBackend.Chat` (port `5040`). The Spect API
is also needed for the user and comment cards.
