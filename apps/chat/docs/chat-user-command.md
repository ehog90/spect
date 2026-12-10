# Chat — the `/user` command and user actions (`userActions`)

In the chat input, the user types `/user`, then `@` and part of a name, and picks a user from the menu:

```
/user @paulina
```

The answer comes back at once (Claude is not called). It holds a **`userActions`** block: the picked user (hydrated,
the full `User`) and a list of actions. The UI shows the actions as buttons. When the user clicks one, the UI sends
the action's `message` as the next message, and Claude does it like a typed request (it opens the cadre sheet, shows
the word cloud, asks for the Disqus block type…).

Behind it are MCP primitives of `spect-mcp` (`apps/mcp`), which `spect-chat` proxies:

| MCP | What | Chat endpoint |
|-----|------|---------------|
| Prompt `user` (argument `userId`) | The `/user` command | `POST /api/chat` with `command` |
| Resource template `spect://users/{userId}` | A user as a resource | (inside the `user` prompt) |
| `search_users` tool (and `completion/complete` for `userId`) | Finding users for the `@` mention | `GET /api/chat/mentions/users` |
| `prompts/list` | The `/` menu | `GET /api/chat/prompts` |

## The UI flow

1. **`/` menu.** When the input starts with `/`, show the commands from
   [`GET /api/chat/prompts`](#get-apichatprompts) (load them once per session). `/user` is the one this page is
   about. The other prompts (`last_active_users`, `last_active_threads`) work too, see
   [Other commands](#other-commands).
2. **`@` mention.** After `/user `, typing `@` and at least 2 characters opens a user menu from
   [`GET /api/chat/mentions/users?q=…`](#get-apichatmentionsusers) (debounce about 200 ms). Show each user as
   `name`, with `@username` and the `label` as a second line. Picking one turns `@paulina` into a chip.
3. **Send.** Send the typed text as `message` and the pick as `command`:

   ```json
   {
     "conversationId": "0aa1…",
     "message": "/user @Paulina",
     "command": { "prompt": "user", "arguments": { "userId": "12345" } }
   }
   ```

   `arguments.userId` takes the `userId` of the mention, or its `uri` (`spect://users/12345`). Without a picked user
   (the user typed `/user paulina` and pressed Enter), do not send a `command`. Send the text as a normal message,
   and Claude handles it (it may send a [`userChoices`](chat-user-choice.md) block).
4. **Answer.** The `done` event carries the `text` ("Paulina (Pauli88): mit csináljak vele?") and one
   [`userActions`](#useractionsblock) block. Show the user card and the actions under the text, grouped.
5. **Action.** Clicking an action sends its `message` as the **next message of the same conversation**, as if the
   user had typed it. Show it in the conversation like any user message, and disable the block. Claude answers that
   message as usual, with the usual blocks (`cadreSheets`, `wordClouds`, `userVotes`, `disqusBlockChoices`…).

After `/user`, a typed follow-up ("és mit írt ma?") is also about the picked user: the conversation history holds the
pick.

## `UserActionsBlock`

New field of [`ChatResponse`](chat.md#chatresponse):

```ts
import { User } from '@app/types/user.type';

export type ChatResponse = {
   // …existing fields…
   /** The answer to `/user`. At most one block; empty array otherwise, never null. */
   userActions: UserActionsBlock[];
};

export type UserActionsBlock = {
   /** Disqus user ID. */
   userId: string;
   /** The name as the chat writes it: "customName (disqusName)", else "first other name (disqusName)", else disqusName. */
   name: string;
   /** The user, the same object `GET /api/users/{userId}` returns. `null` when the Spect API does not know them. */
   user: User | null;
   /** The actions, in display order, grouped by `group`. */
   actions: UserAction[];
};

export type UserAction = {
   id: UserActionId;
   group: 'profile' | 'comments' | 'votes' | 'moderation';
   /** Button label (Hungarian). */
   label: string;
   /** The message to send when the action is clicked. Send it as is. */
   message: string;
};

export type UserActionId =
   | 'cadreSheet' | 'images' | 'heatmap' | 'wordCloud1' | 'wordCloud7' | 'slidingWordCloud'
   | 'lastComments' | 'lastRegorings'
   | 'votesCast' | 'votesReceived' | 'voteBalance'
   | 'disqusBlock' | 'liftDisqusBlock';
```

| `id` | `group` | `label` | What Claude does with the `message` |
|------|---------|---------|------------------------------------|
| `cadreSheet` | `profile` | Káderlap | `cadreSheets` block |
| `images` | `profile` | Képek | `userImages` block |
| `heatmap` | `profile` | Hőtérkép | `heatmaps` block |
| `wordCloud1` | `profile` | Szófelhő (1 nap) | `wordClouds` block, `days: 1` |
| `wordCloud7` | `profile` | Szófelhő (7 nap) | `wordClouds` block, `days: 7` |
| `slidingWordCloud` | `profile` | Csúszóablakos szófelhő | `slidingWordClouds` block |
| `lastComments` | `comments` | Utolsó kommentek | `commentSearches` block |
| `lastRegorings` | `comments` | Utolsó regorozások | `regoringSearches` block |
| `votesCast` | `votes` | Leadott szavazatok (24 óra) | `userVotes` block |
| `votesReceived` | `votes` | Kapott szavazatok (24 óra) | `userVotesReceived` block |
| `voteBalance` | `votes` | Szavazatmérleg (24 óra) | `userVoteBalances` block |
| `disqusBlock` | `moderation` | Disqus blokk | `disqusBlockChoices` block (the type is chosen there, see [`chat-disqus-block.md`](chat-disqus-block.md)) |
| `liftDisqusBlock` | `moderation` | Disqus blokk feloldása | Lifts the block. **Only present when the user is blocked** (`user.disqusBlocked` is set). |

- The `message` names the user with their ID ("Nyisd meg a(z) „Paulina (Pauli88)” (12345) felhasználó
  káderlapját."), so Claude does not have to search for the user again. Do not build the messages yourself: the
  list and the wording may change, and the block always has the current ones.
- Use `id` for icons and for tests, not `label`.
- Suggested group headings: *Profil*, *Kommentek*, *Szavazatok*, *Moderáció*. Show the moderation group last, and
  `liftDisqusBlock` (when present) next to `disqusBlock`.
- When the user is not found (deleted, not in the user cache), there is **no block**, and the `text` says so
  ("Nem találom ezt a felhasználót. Válaszd ki újra, vagy írd be a nevét."). Show it as a normal answer.

Example `done` payload:

```json
{
  "conversationId": "0aa1…",
  "text": "Paulina (Pauli88): mit csináljak vele?",
  "users": [], "comments": [], "threads": [],
  "userImages": [], "cadreSheets": [], "wordClouds": [], "slidingWordClouds": [], "heatmaps": [],
  "commentSearches": [], "regoringSearches": [], "forumActivities": [],
  "backfillChoices": [], "disqusBlockChoices": [], "userChoices": [],
  "userActions": [{
    "userId": "12345",
    "name": "Paulina (Pauli88)",
    "user": { "userId": "12345", "customName": "Paulina", "lastKnownNames": { "displayName": "Pauli88", "userName": "pauli88" }, "label": "troll", "…": "…" },
    "actions": [
      { "id": "cadreSheet", "group": "profile", "label": "Káderlap", "message": "Nyisd meg a(z) „Paulina (Pauli88)” (12345) felhasználó káderlapját." },
      { "id": "wordCloud1", "group": "profile", "label": "Szófelhő (1 nap)", "message": "Mutasd a(z) „Paulina (Pauli88)” (12345) felhasználó 1 napos szófelhőjét." },
      { "id": "disqusBlock", "group": "moderation", "label": "Disqus blokk", "message": "Blokkold Disquson a(z) „Paulina (Pauli88)” (12345) felhasználót." }
    ]
  }],
  "userVotes": [], "userVotesReceived": [], "userVoteBalances": [],
  "stopReason": "end_turn",
  "summary": "/user Paulina (Pauli88)"
}
```

(The example shows 3 of the actions.)

### Events

The `/user` turn streams like any other answer, only shorter: `conversation`, then a `tool` event pair with
`name: "user"` (`started`, then `succeeded`, or `failed` when the user was not found), one `text` event with the
whole text, and `done`.

## `GET /api/chat/prompts`

The slash commands: the prompts of the MCP server.

```ts
export type ChatPrompt = {
   /** The command without the slash: `user`, `last_active_users`, `last_active_threads`. */
   name: string;
   title: string | null;
   description: string | null;
   arguments: { name: string; description: string | null; required: boolean }[];
};
```

```json
[
  {
    "name": "user",
    "title": "User",
    "description": "Pick a user and choose what to do with them: cadre sheet, pictures, heatmap, word clouds, last comments and regorings, votes, Disqus block.",
    "arguments": [{ "name": "userId", "description": "Disqus user ID, or a spect://users/{userId} resource URI. …", "required": true }]
  },
  { "name": "last_active_users", "title": "Last active users", "description": "…", "arguments": [{ "name": "forumId", "…": "…", "required": false }, { "name": "count", "…": "…", "required": false }] }
]
```

The `userId` argument of `user` is filled from the `@` mention. The descriptions are in English (they come from the
MCP server). Show a Hungarian label for the commands you know (`/user`: *Felhasználó kiválasztása*).

## `GET /api/chat/mentions/users`

Users matching a typed name, for the `@` menu. It runs the MCP tool `search_users`, so it finds custom names and
other names as well, like the chat itself.

| Name    | Type   | Required | Default | Description |
|---------|--------|----------|---------|-------------|
| `q`     | string | yes      | —       | The text after `@`. Empty or missing returns `[]`. |
| `limit` | int    | no       | `10`    | 1-50. |

```ts
export type UserMention = {
   /** The MCP resource: `spect://users/{userId}`. */
   uri: string;
   userId: string;
   /** Main name: the custom name, else the first other name, else the Disqus name. */
   name: string;
   /** The name the user chose on Disqus. */
   disqusName: string | null;
   /** The Disqus username. */
   username: string | null;
   label: string | null;
};
```

```json
[
  { "uri": "spect://users/12345", "userId": "12345", "name": "Paulina", "disqusName": "Pauli88", "username": "pauli88", "label": "troll" },
  { "uri": "spect://users/67890", "userId": "67890", "name": "Paulina B", "disqusName": "PaulinaB", "username": "paulinab", "label": null }
]
```

`502` with `{ "error": "…" }` when the user worker cannot be reached.

## Other commands

`forum` is the same for a forum: `/forum @présház` returns a `forumActions` block, see
[`chat-forum-command.md`](chat-forum-command.md). `last_active_users` and `last_active_threads` are answered without Claude too, with a `lastActiveUsers` or
`lastActiveThreads` block that the UI loads itself. See [`chat-activity-commands.md`](chat-activity-commands.md).
Any other prompt sends the MCP prompt's text to Claude instead of the typed `message`. An unknown prompt, or a bad
argument, fails the turn with the error "The command could not be run: …" (`502` in JSON mode, an `error` event
when streaming).

## Angular example

Sending the command. This extends `ChatService.send` from [`chat.md`](chat.md#angular-example) with an optional
`command`:

```ts
export type ChatCommand = { prompt: string; arguments?: Record<string, string> };

// in ChatService
public send(message: string, conversationId: string | null, command?: ChatCommand): Observable<ChatEvent> {
   const body = JSON.stringify({ conversationId, message, command });
   // …the rest is unchanged
}
```

The actions block:

```ts
import { Component, computed, input, output, signal } from '@angular/core';
import { UserAction, UserActionsBlock } from '@app/types/chat.type';

const GROUPS: { key: UserAction['group']; title: string }[] = [
   { key: 'profile', title: 'Profil' },
   { key: 'comments', title: 'Kommentek' },
   { key: 'votes', title: 'Szavazatok' },
   { key: 'moderation', title: 'Moderáció' },
];

@Component({
   selector: 'app-chat-user-actions',
   standalone: true,
   template: `
      <div class="user-actions">
         <header>{{ block().name }}</header>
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
export class ChatUserActionsComponent {
   public block = input.required<UserActionsBlock>();
   /** The message to send as the next turn of the same conversation. */
   public chosen = output<string>();

   protected sent = signal(false);
   protected groups = computed(() =>
      GROUPS.map(g => ({ ...g, actions: this.block().actions.filter(a => a.group === g.key) }))
         .filter(g => g.actions.length > 0));

   protected choose(action: UserAction): void {
      if (this.sent()) return;
      this.sent.set(true);
      this.chosen.emit(action.message);
   }
}
```

```html
@for (block of response.userActions; track block.userId) {
   <app-chat-user-actions [block]="block" (chosen)="sendMessage($event)" />
}
```

## For other MCP clients

The same primitives work in any MCP client connected to `spect-mcp` (`apps/mcp`) (`/mcp`), for example Claude Desktop:

- **Resource template** `spect://users/{userId}` (`application/json`): the user's details (names, status, label,
  join date, last seen), the same object as `get_user_details`. Reading an unknown ID fails with
  "No cached user with ID …".
- **Completion** (`completion/complete`) for the `userId` argument, both of the resource template
  (`ref/resource`, `spect://users/{userId}`) and of the `user` prompt (`ref/prompt`, `user`): the typed text is
  searched like `search_users`, and up to 20 matching user IDs are offered (`hasMore` when there are more).
- **Prompt** `user` (`userId`: an ID or a `spect://users/…` URI): two user messages. The first is the user as an
  embedded resource. The second asks the model to name the user and offer the actions. The SPECT chat does not send
  this text to Claude: it reads the embedded resource and builds the `userActions` block itself.

## How it works (for reference)

- `POST /api/chat` with `command.prompt = "user"` calls MCP `prompts/get user` with the `userId`. It takes the
  user from the embedded `spect://users/{userId}` resource, loads the full `User` from `GET /api/users/{userId}`, and
  builds the block. No Claude call is made, so the turn costs no tokens and takes well under a second.
- The turn is added to the conversation history: the typed message with the resource (the user's JSON), and the
  answer text. A later message in the same conversation therefore knows who was picked. The turn is stored like
  any other (`GET /api/chat/conversations/{id}` shows it with its block).
- The action messages name the user with the ID. The system prompt tells Claude to use that ID instead of searching
  again.
