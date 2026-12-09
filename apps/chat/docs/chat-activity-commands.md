# Chat — `/last_active_users` and `/last_active_threads` (`lastActiveUsers`, `lastActiveThreads`)

In the chat input, the user picks one of these commands from the `/` menu:

```
/last_active_users
/last_active_threads
```

The answer comes back at once, and Claude is not called. It holds a block with the **parameters** only:
`lastActiveUsers` or `lastActiveThreads`. The chat loads no data. **The UI loads the list itself** from the Spect API
and shows it under the text:

| Command                | Block               | The UI loads |
|------------------------|---------------------|--------------|
| `/last_active_users`   | `lastActiveUsers`   | [`GET /api/users/recent-user-activity?forumId=&limit=`](#get-apiusersrecent-user-activity) |
| `/last_active_threads` | `lastActiveThreads` | [`GET /api/threads?hours=&limit=&search=`](#get-apithreads) |

This always happens for these two commands. It does not matter whether the command has arguments. Earlier, the
prompt's text went to Claude, which wrote a table. That no longer happens.

## The UI flow

1. **`/` menu.** The commands come from [`GET /api/chat/prompts`](chat-user-command.md#get-apichatprompts), as for
   `/user`. Suggested Hungarian labels: `/last_active_users` *Legutóbb aktív felhasználók*, `/last_active_threads`
   *Legutóbb aktív szálak*.
2. **Send.** Send the typed text as `message` and the command as `command`. The arguments are optional, and all
   values are strings:

   ```json
   {
     "conversationId": "0aa1…",
     "message": "/last_active_threads",
     "command": { "prompt": "last_active_threads", "arguments": { "hours": "48", "count": "20" } }
   }
   ```

   | Command                | Argument  | Default | Range / meaning |
   |------------------------|-----------|---------|-----------------|
   | `last_active_users`    | `forumId` | all forums | Disqus forum ID (short name), e.g. `preshaz-1`. |
   | `last_active_users`    | `count`   | `10`    | Users per forum, clamped to 1-200. |
   | `last_active_threads`  | `hours`   | `24`    | Look-back window, clamped to 1-168. |
   | `last_active_threads`  | `count`   | `10`    | Threads, clamped to 1-100. |
   | `last_active_threads`  | `search`  | none    | Text to match against the thread title or slug. |

   A message that is only `/last_active_users` or `/last_active_threads`, sent without `command`, is treated the
   same way, with the default arguments. A `count` or `hours` that is not a whole number fails the turn with
   "The command could not be run: count must be a whole number, got '…'." (`502` in JSON mode, an `error` event
   when streaming).
3. **Answer.** The `done` event carries a one-sentence `text` ("Az elmúlt 24 óra aktív szálai láthatók.") and one
   block. Load the list with the block's parameters and show it under the text.
4. **Follow-up.** The turn is kept in the conversation history. A typed follow-up ("ki a legaktívabb?") goes to
   Claude as usual. Claude does not see the list the UI shows, so it loads the data again with its own tools.

## `LastActiveUsersBlock` and `LastActiveThreadsBlock`

New fields of [`ChatResponse`](chat.md#chatresponse):

```ts
export type ChatResponse = {
   // …existing fields…
   /** The answer to `/last_active_users`. At most one block; empty array otherwise, never null. */
   lastActiveUsers: LastActiveUsersBlock[];
   /** The answer to `/last_active_threads`. At most one block; empty array otherwise, never null. */
   lastActiveThreads: LastActiveThreadsBlock[];
};

/** Parameters of `GET /api/users/recent-user-activity`. */
export type LastActiveUsersBlock = {
   /** Only this forum (Disqus forum ID). `null` = all watched forums. */
   forumId: string | null;
   /** How many users to show per forum (1-200). Send it as `limit`. */
   count: number;
};

/** Parameters of `GET /api/threads`. */
export type LastActiveThreadsBlock = {
   /** Look back this many hours from the time of loading (1-168). */
   hours: number;
   /** How many threads to show (1-100). Send it as `limit`. */
   count: number;
   /** Title / slug filter. `null` = no filter. */
   search: string | null;
};
```

Turns stored before this change (`GET /api/chat/conversations/{id}` returns them as they were saved) have neither
field. Read them as `response.lastActiveUsers ?? []` and `response.lastActiveThreads ?? []`.

Example `done` payload of `/last_active_threads` (the other block arrays are empty, as always):

```json
{
  "conversationId": "0aa195ff6a184370b1abdbc366cc0f01",
  "text": "Az elmúlt 24 óra aktív szálai láthatók.",
  "users": [], "comments": [], "threads": [],
  "…": "…",
  "lastActiveUsers": [],
  "lastActiveThreads": [{ "hours": 24, "count": 10, "search": null }],
  "forumActions": [],
  "stopReason": "end_turn",
  "summary": "/last_active_threads"
}
```

### Events

The turn streams like any other answer, only shorter: `conversation`, then a `tool` event pair with `name` set to
the command (`last_active_users` or `last_active_threads`, `started`, then `succeeded` or `failed`), one `text` event
with the whole text, and `done`.

### Time windows and reopened conversations

Both lists are **relative to now**. The blocks hold no fixed `from` / `to`. A conversation reopened later
(`GET /api/chat/conversations/{id}`) shows the current list, not the one from the time of the answer. Mark it
accordingly (for example *"most"* next to the title), and offer a "Frissítés" button that loads it again with the
same parameters.

## `GET /api/users/recent-user-activity`

The users who commented recently, grouped by forum, most recently active first. Served by `spect-api`. It is
built from the comments ingested in the **last 10 minutes**, so a quiet forum may be missing or have fewer users
than `count`.

New optional query parameters (without them the endpoint works as before):

| Name      | Type   | Required | Default | Description |
|-----------|--------|----------|---------|-------------|
| `forumId` | string | no       | all     | Only this forum. Case-insensitive. |
| `limit`   | int    | no       | all     | At most this many users per forum, clamped to 1-200. |

```
GET /api/users/recent-user-activity?forumId={forumId}&limit={count}
```

Leave out `forumId` when it is `null`.

```ts
export type RecentUserActivity = {
   forumId: string;
   /** Most recently active first. */
   activity: { userId: string; lastTime: string; count: number }[];
};
```

```json
[
  {
    "forumId": "preshaz-1",
    "activity": [
      { "userId": "12345", "lastTime": "2026-12-01T13:02:11Z", "count": 3 },
      { "userId": "67890", "lastTime": "2026-12-01T12:58:40Z", "count": 1 }
    ]
  }
]
```

The response holds IDs only. Resolve the names with `GET /api/users/{userId}`, and the forum names from the watched
forums the UI already loads, as the existing activity view does. Show the users with the chat's naming rule:
`customName (disqusName)`.

## `GET /api/threads`

The existing thread list endpoint, unchanged ([Thread object](threads.md#thread-object)):

```
GET /api/threads?hours={hours}&limit={count}&search={search}
```

Leave out `search` when it is `null`. The endpoint returns the threads of the window in its own order: by comment
count without `search`, newest first with `search`. Show them in that order, as the existing thread list does.

## Angular example

```ts
import { Component, inject, input } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { switchMap } from 'rxjs';
import { LastActiveThreadsBlock, LastActiveUsersBlock } from '@app/types/chat.type';
import { RecentUserActivity } from '@app/types/user.type';
import { SavedThread } from '@app/types/thread.type';

@Component({
   selector: 'app-chat-last-active-users',
   standalone: true,
   template: `
      @for (forum of activity() ?? []; track forum.forumId) {
         <app-recent-user-activity [forum]="forum" />
      }
   `,
})
export class ChatLastActiveUsersComponent {
   private http = inject(HttpClient);
   public block = input.required<LastActiveUsersBlock>();

   protected activity = toSignal(toObservable(this.block).pipe(switchMap(block => {
      let params = new HttpParams().set('limit', block.count);
      if (block.forumId) params = params.set('forumId', block.forumId);
      return this.http.get<RecentUserActivity[]>('/api/users/recent-user-activity', { params });
   })));
}

@Component({
   selector: 'app-chat-last-active-threads',
   standalone: true,
   template: `<app-thread-list [threads]="threads() ?? []" />`,
})
export class ChatLastActiveThreadsComponent {
   private http = inject(HttpClient);
   public block = input.required<LastActiveThreadsBlock>();

   protected threads = toSignal(toObservable(this.block).pipe(switchMap(block => {
      let params = new HttpParams().set('hours', block.hours).set('limit', block.count);
      if (block.search) params = params.set('search', block.search);
      return this.http.get<SavedThread[]>('/api/threads', { params });
   })));
}
```

```html
@for (block of response.lastActiveUsers; track $index) {
   <app-chat-last-active-users [block]="block" />
}
@for (block of response.lastActiveThreads; track $index) {
   <app-chat-last-active-threads [block]="block" />
}
```

Sending the command uses `ChatService.send(message, conversationId, command)` from
[`chat-user-command.md`](chat-user-command.md#angular-example).

## For other MCP clients

The MCP prompts `last_active_users` and `last_active_threads` of `spect-mcp` (`apps/mcp`) are unchanged. Other MCP
clients (for example Claude Desktop) still get the instruction text, and their model builds the table. Only the
SPECT chat answers them with blocks.
