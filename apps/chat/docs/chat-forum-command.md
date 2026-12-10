# Chat — the `/forum` command and forum actions (`forumActions`)

In the chat input, the user types `/forum`, then `@` and part of a forum name, and picks a forum from the menu:

```
/forum @présház
```

The answer comes back at once (Claude is not called). It holds a **`forumActions`** block: the picked forum
(hydrated, the full `WatchedForum`) and a list of actions. The UI shows the actions as buttons. When the user clicks
one, the UI sends the action's `message` as the next message, and Claude does it like a typed request (it draws the
activity graph, shows the last comments…). One action, *Legutóbb aktív felhasználók*, carries a `command` instead:
it runs `/last_active_users` for the forum, also without Claude.

It works like [`/user`](chat-user-command.md). Behind it are MCP primitives of `spect-mcp` (`apps/mcp`), which `spect-chat`
proxies:

| MCP | What | Chat endpoint |
|-----|------|---------------|
| Prompt `forum` (argument `forumId`) | The `/forum` command | `POST /api/chat` with `command` |
| Resource template `spect://forums/{forumId}` | A forum as a resource | (inside the `forum` prompt) |
| `search_forums` tool (and `completion/complete` for `forumId`) | Finding forums for the `@` mention | `GET /api/chat/mentions/forums` |
| `prompts/list` | The `/` menu | [`GET /api/chat/prompts`](chat-user-command.md#get-apichatprompts) |

## The UI flow

1. **`/` menu.** `/forum` is listed by [`GET /api/chat/prompts`](chat-user-command.md#get-apichatprompts) with one
   argument, `forumId` (required). Suggested Hungarian label: *Fórum kiválasztása*.
2. **`@` mention.** After `/forum `, typing `@` opens a forum menu from
   [`GET /api/chat/mentions/forums?q=…`](#get-apichatmentionsforums). There are only a few forums, so open it at once
   on `@` (with an empty `q` it returns all active forums) and filter as the user types. Show each forum as `name`,
   with the `forumId` as a second line. Picking one turns `@présház` into a chip.
3. **Send.** Send the typed text as `message` and the pick as `command`:

   ```json
   {
     "conversationId": "0aa1…",
     "message": "/forum @Présház",
     "command": { "prompt": "forum", "arguments": { "forumId": "preshaz-1" } }
   }
   ```

   `arguments.forumId` takes the `forumId` of the mention, or its `uri` (`spect://forums/preshaz-1`). The ID is
   case-insensitive. Without a picked forum, do not send a `command`: send the text as a normal message, and Claude
   handles it.
4. **Answer.** The `done` event carries the `text` ("Présház: mit csináljak vele?") and one
   [`forumActions`](#forumactionsblock) block. Show the forum card (its colours and icon) and the actions under the
   text, grouped.
5. **Action.** Clicking an action sends the **next message of the same conversation**: its `message`, and its
   `command` when the action has one (see below). Show the `message` in the conversation like any user message, and
   disable the block.

After `/forum`, a typed follow-up ("és ma mi volt ott?") is also about the picked forum: the conversation history
holds the pick.

## `ForumActionsBlock`

New field of [`ChatResponse`](chat.md#chatresponse):

```ts
import { WatchedForum } from '@app/types/forum.type';
import { ChatCommand } from '@app/types/chat.type';

export type ChatResponse = {
   // …existing fields…
   /** The answer to `/forum`. At most one block; empty array otherwise, never null. */
   forumActions: ForumActionsBlock[];
};

export type ForumActionsBlock = {
   /** Disqus forum ID (short name), e.g. `preshaz-1`. */
   forumId: string;
   /** The forum's name; the ID when it has none. */
   name: string;
   /** True when the forum's ingestion is paused: it gets no new comments. */
   deactivated: boolean;
   /** The forum, the same object `GET /api/watched-forums/{disqusId}` returns. `null` when the Spect API does not know it. */
   forum: WatchedForum | null;
   /** The actions, in display order, grouped by `group`. */
   actions: ForumAction[];
};

export type ForumAction = {
   id: ForumActionId;
   group: 'activity' | 'comments' | 'threads';
   /** Button label (Hungarian). */
   label: string;
   /** The message to send when the action is clicked. Send it as is. */
   message: string;
   /** When set, send it as the request's `command` together with `message`. `null` for a plain message. */
   command: ChatCommand | null;
};

export type ForumActionId =
   | 'activityGraph1' | 'activityGraph7' | 'lastActiveUsers'
   | 'lastComments' | 'lastRegorings'
   | 'newestThreads';
```

`WatchedForum` is the object of `GET /api/watched-forums/{disqusId}`:
`{ disqusID, name, deactivated, visualData: { backgroundColor, foregroundColor, icon } }`.

| `id` | `group` | `label` | What happens |
|------|---------|---------|--------------|
| `activityGraph1` | `activity` | Aktivitási gráf (1 nap) | Claude: `forumActivities` block, `days: 1` |
| `activityGraph7` | `activity` | Aktivitási gráf (7 nap) | Claude: `forumActivities` block, `days: 7` |
| `lastActiveUsers` | `activity` | Legutóbb aktív felhasználók | **No Claude.** `command` is `{ prompt: "last_active_users", arguments: { forumId } }`: a `lastActiveUsers` block for the forum, see [`chat-activity-commands.md`](chat-activity-commands.md) |
| `lastComments` | `comments` | Utolsó kommentek | Claude: `commentSearches` block with the forum |
| `lastRegorings` | `comments` | Utolsó regorozások | Claude: `regoringSearches` block with the forum |
| `newestThreads` | `threads` | Legújabb szálak | Claude: `threads` (the newest threads of the forum) |

- The `message` names the forum with its ID ("Rajzold ki a(z) „Présház” (preshaz-1) fórum aktivitási gráfját az
  elmúlt 7 napra."), so Claude does not have to search for the forum again. Do not build the messages yourself:
  the list and the wording may change, and the block always has the current ones.
- Send the action with the same `ChatService.send(message, conversationId, command)` as a typed command:
  `send(action.message, conversationId, action.command ?? undefined)`.
- Use `id` for icons and for tests, not `label`.
- Suggested group headings: *Aktivitás*, *Kommentek*, *Szálak*.
- A forum whose ingestion is paused (`deactivated: true`) can be picked too (by its ID; the `@` menu lists only
  active forums). Its actions show the archive; the text says "(a gyűjtése szünetel)". Show a *szünetel* badge.
- When the forum is not found (not watched), there is **no block**, and the `text` says so ("Nem találom ezt a
  fórumot. Válaszd ki újra, vagy írd be a nevét."). Show it as a normal answer.

Example `done` payload:

```json
{
  "conversationId": "0aa1…",
  "text": "Présház: mit csináljak vele?",
  "users": [], "comments": [], "threads": [],
  "…": "…",
  "userActions": [], "lastActiveUsers": [], "lastActiveThreads": [],
  "forumActions": [{
    "forumId": "preshaz-1",
    "name": "Présház",
    "deactivated": false,
    "forum": { "disqusID": "preshaz-1", "name": "Présház", "deactivated": false, "visualData": { "backgroundColor": "#c00", "foregroundColor": "#fff", "icon": "…" } },
    "actions": [
      { "id": "activityGraph7", "group": "activity", "label": "Aktivitási gráf (7 nap)", "message": "Rajzold ki a(z) „Présház” (preshaz-1) fórum aktivitási gráfját az elmúlt 7 napra.", "command": null },
      { "id": "lastActiveUsers", "group": "activity", "label": "Legutóbb aktív felhasználók", "message": "/last_active_users preshaz-1", "command": { "prompt": "last_active_users", "arguments": { "forumId": "preshaz-1" } } },
      { "id": "lastComments", "group": "comments", "label": "Utolsó kommentek", "message": "Mutasd a(z) „Présház” (preshaz-1) fórum utolsó kommentjeit.", "command": null }
    ]
  }],
  "stopReason": "end_turn",
  "summary": "/forum Présház"
}
```

(The example shows 3 of the actions.)

### Events

The `/forum` turn streams like `/user`: `conversation`, then a `tool` event pair with `name: "forum"` (`started`,
then `succeeded`, or `failed` when the forum was not found), one `text` event with the whole text, and `done`.

## `GET /api/chat/mentions/forums`

Active forums matching a typed name, for the `@` menu. It runs the MCP tool `search_forums`, which ignores case and
accents ("preshaz" finds *Présház*).

| Name    | Type   | Required | Default | Description |
|---------|--------|----------|---------|-------------|
| `q`     | string | no       | —       | The text after `@`. Empty or missing returns all active forums. |
| `limit` | int    | no       | `20`    | 1-50. |

```ts
export type ForumMention = {
   /** The MCP resource: `spect://forums/{forumId}`. */
   uri: string;
   forumId: string;
   name: string;
};
```

```json
[
  { "uri": "spect://forums/preshaz-1", "forumId": "preshaz-1", "name": "Présház" }
]
```

Sorted by name. `502` with `{ "error": "…" }` when the MCP server cannot be reached.

## Angular example

```ts
import { Component, computed, input, output, signal } from '@angular/core';
import { ChatCommand, ForumAction, ForumActionsBlock } from '@app/types/chat.type';

const GROUPS: { key: ForumAction['group']; title: string }[] = [
   { key: 'activity', title: 'Aktivitás' },
   { key: 'comments', title: 'Kommentek' },
   { key: 'threads', title: 'Szálak' },
];

@Component({
   selector: 'app-chat-forum-actions',
   standalone: true,
   template: `
      <div class="forum-actions"
           [style.background]="block().forum?.visualData?.backgroundColor"
           [style.color]="block().forum?.visualData?.foregroundColor">
         <header>
            {{ block().name }}
            @if (block().deactivated) { <span class="badge">szünetel</span> }
         </header>
         @for (group of groups(); track group.key) {
            <section>
               <h4>{{ group.title }}</h4>
               @for (action of group.actions; track action.id) {
                  <button type="button" [disabled]="sent()" (click)="choose(action)">{{ action.label }}</button>
               }
            </section>
         }
      </div>
   `,
})
export class ChatForumActionsComponent {
   public block = input.required<ForumActionsBlock>();
   /** The next turn of the same conversation: the message, with the command when the action has one. */
   public chosen = output<{ message: string; command?: ChatCommand }>();

   protected sent = signal(false);
   protected groups = computed(() =>
      GROUPS.map(g => ({ ...g, actions: this.block().actions.filter(a => a.group === g.key) }))
         .filter(g => g.actions.length > 0));

   protected choose(action: ForumAction): void {
      if (this.sent()) return;
      this.sent.set(true);
      this.chosen.emit({ message: action.message, command: action.command ?? undefined });
   }
}
```

```html
@for (block of response.forumActions ?? []; track block.forumId) {
   <app-chat-forum-actions [block]="block" (chosen)="sendMessage($event.message, $event.command)" />
}
```

Turns stored before this change have no `forumActions`: read it as `response.forumActions ?? []`.

## For other MCP clients

The same primitives work in any MCP client connected to `spect-mcp` (`apps/mcp`) (`/mcp`), for example Claude Desktop:

- **Resource template** `spect://forums/{forumId}` (`application/json`): the forum (`disqusId`, `name`,
  `deactivated`), the same object as `get_watched_forum`. The ID is case-insensitive. Reading a forum that is not
  watched fails with "No watched forum with ID …".
- **Completion** (`completion/complete`) for the `forumId` argument, both of the resource template
  (`ref/resource`, `spect://forums/{forumId}`) and of the `forum` prompt (`ref/prompt`, `forum`): the watched forums
  whose name or ID contains the typed text (ignoring case and accents), active ones first, up to 50. An empty text
  offers all of them.
- **Prompt** `forum` (`forumId`: an ID or a `spect://forums/…` URI): two user messages. The first is the forum as an
  embedded resource. The second asks the model to name the forum and offer the actions. The SPECT chat does not send
  this text to Claude: it reads the embedded resource and builds the `forumActions` block itself.

## How it works (for reference)

- `POST /api/chat` with `command.prompt = "forum"` calls MCP `prompts/get forum` with the `forumId`. It takes the
  forum from the embedded `spect://forums/{forumId}` resource, loads the full `WatchedForum` from
  `GET /api/watched-forums/{disqusId}`, and builds the block. No Claude call is made.
- The turn is added to the conversation history: the typed message with the resource (the forum's JSON), and the
  answer text. A later message in the same conversation therefore knows which forum was picked.
- The action messages name the forum with the ID. The system prompt tells Claude to use that ID instead of
  searching again.
