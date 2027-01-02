# Chat — UI guide to the 2026-12-01 changes

This guide is for the SPECT UI developers. It collects everything the chat UI must change for the backend releases
of 2026-12-01 (`2026-12-01-1` … `2026-12-01-5` in [`CHANGELOG.MD`](../../backend/CHANGELOG.MD)), in the order to build
them. Each section links to the detailed page with the full types, payloads and Angular examples.

| # | What | New in `ChatResponse` | Details |
|---|------|-----------------------|---------|
| 1 | Received votes and vote balance | `userVotesReceived`, `userVoteBalances` | [`chat-user-votes.md`](chat-user-votes.md) |
| 2 | User picker for ambiguous names | `userChoices` | [`chat-user-choice.md`](chat-user-choice.md) |
| 3 | Slash commands: `/` menu, `command` in the request | — | [`chat-user-command.md`](chat-user-command.md) |
| 4 | `/user @name` | `userActions` | [`chat-user-command.md`](chat-user-command.md) |
| 5 | `/forum @name` | `forumActions` | [`chat-forum-command.md`](chat-forum-command.md) |
| 6 | `/last_active_users`, `/last_active_threads` | `lastActiveUsers`, `lastActiveThreads` | [`chat-activity-commands.md`](chat-activity-commands.md) |

Nothing was removed or renamed. A UI that ignores the new fields keeps working: plain messages are answered as
before.

---

## 0. Types and compatibility

Add the new arrays to `ChatResponse` (all are **empty arrays, never null**, in new answers):

```ts
export type ChatResponse = {
   // …existing fields…
   userChoices: UserChoiceBlock[];
   userActions: UserActionsBlock[];
   userVotesReceived: UserVotesReceivedBlock[];
   userVoteBalances: UserVoteBalanceBlock[];
   lastActiveUsers: LastActiveUsersBlock[];
   lastActiveThreads: LastActiveThreadsBlock[];
   forumActions: ForumActionsBlock[];
   placesMaps: PlacesMapBlock[]; // see chat-map.md
};
```

**Stored turns.** `GET /api/chat/conversations/{id}` returns each turn as it was saved. Turns from before a release
lack that release's fields, so always read them with `?? []`:

```ts
const forumActions = response.forumActions ?? [];
```

Render the blocks under the answer `text`, like the existing blocks (`cadreSheets`, `wordClouds`,
`forumActivities`…).

## 1. Received votes and vote balance

Two parameter blocks, the same pattern as `userVotes`: the chat sends the parameters, the UI loads the data.

| Block | Load from | Show |
|-------|-----------|------|
| `userVotesReceived` | `GET /api/votes/user-votes-received` | How many up/downvotes the user's comments got, and from whom |
| `userVoteBalances` | `GET /api/votes/user-vote-balance` | Votes given and received side by side |

The windows are fixed (`from` / `to`), so a reopened conversation shows the same period. See
[`chat-user-votes.md`](chat-user-votes.md).

## 2. User picker (`userChoices`)

When a name in the question matches several users, Claude does nothing with it and asks "Melyik Jinks-re
gondolsz?". The `userChoices` block is **hydrated**: every option already holds the full `User`, so no extra request
is needed.

- Show the candidates as a list (name, label, avatar, status).
- On a pick, send the option's `reply` **as is** as the next message of the same conversation, then disable the
  block. Claude then answers the original question for that user.

See [`chat-user-choice.md`](chat-user-choice.md).

## 3. Slash commands — the common part

This is the base for sections 4-6. Build it once.

### The `/` menu

When the input starts with `/`, show the commands from **`GET /api/chat/prompts`** (load once per session). Today it
returns `user`, `forum`, `last_active_users` and `last_active_threads`. Use your own Hungarian labels for these (the
descriptions from the server are English):

| Command | Label | Argument filled by the UI |
|---------|-------|---------------------------|
| `/user` | Felhasználó kiválasztása | `userId` from the `@` menu (required) |
| `/forum` | Fórum kiválasztása | `forumId` from the `@` menu (required) |
| `/last_active_users` | Legutóbb aktív felhasználók | `forumId`, `count` (optional) |
| `/last_active_threads` | Legutóbb aktív szálak | `hours`, `count`, `search` (optional) |

An unknown command name in the list can be offered as is: the backend runs it through Claude.

### The `@` menu

After `/user ` or `/forum `, `@` opens a picker. The endpoint depends on the command:

| Command | Endpoint | When to call | Item shape |
|---------|----------|--------------|------------|
| `/user` | `GET /api/chat/mentions/users?q=&limit=10` | After 2 typed characters, debounced ~200 ms | `{ uri, userId, name, disqusName, username, label }` |
| `/forum` | `GET /api/chat/mentions/forums?q=&limit=20` | At once on `@` (empty `q` = all active forums), then filter | `{ uri, forumId, name }` |

Both return `502 { error }` when the backend cannot be reached: show "nem elérhető" in the menu, and let the user
send the text as a plain message.

Picking an item turns `@paulina` / `@présház` into a chip.

### Sending a command

`POST /api/chat` has a new optional field, `command`. Send the typed text as `message` (it is shown in the history)
and the pick as `command`. All argument values are **strings**:

```ts
export type ChatCommand = { prompt: string; arguments?: Record<string, string> };

// ChatService.send gets an optional third parameter:
public send(message: string, conversationId: string | null, command?: ChatCommand): Observable<ChatEvent> {
   const body = JSON.stringify({ conversationId, message, command });
   // …the rest is unchanged
}
```

```json
{ "conversationId": "0aa1…", "message": "/forum @Présház",
  "command": { "prompt": "forum", "arguments": { "forumId": "preshaz-1" } } }
```

Rules:

- **No pick, no command.** If the user typed `/user paulina` and pressed Enter without picking, send only the text.
  Claude handles it (and may answer with a `userChoices` block).
- `/last_active_users` and `/last_active_threads` typed alone, without `command`, are also recognised.
- These four commands are answered **without Claude**: the answer arrives in well under a second and costs nothing.

### The streamed answer of a command

Same events as any answer, just shorter: `conversation` → `tool` (`started`) → `tool` (`succeeded` or `failed`) →
one `text` with the whole text → `done`. The `tool` event's `name` is the command (`user`, `forum`,
`last_active_users`, `last_active_threads`). Show it with the existing tool indicator, or hide it.

### Errors

A bad argument (for example `count: "sok"`) or an unknown prompt fails the turn with
"The command could not be run: …" (`502` in JSON mode, an `error` event when streaming). Show it like other chat
errors. An unknown **user or forum** is not an error: the answer is a normal `text` with no block ("Nem találom ezt
a felhasználót…" / "…fórumot…").

## 4. `/user @name` → `userActions`

The answer holds one `userActions` block: the picked user (hydrated `User`) and the actions for them, grouped:

| Group | Heading | Actions |
|-------|---------|---------|
| `profile` | Profil | Káderlap, Képek, Hőtérkép, Szófelhő (1 / 7 nap), Csúszóablakos szófelhő |
| `comments` | Kommentek | Utolsó kommentek, Utolsó regorozások |
| `votes` | Szavazatok | Leadott / Kapott szavazatok (24 óra), Szavazatmérleg (24 óra) |
| `moderation` | Moderáció (last) | Disqus blokk, and Disqus blokk feloldása when the user is blocked |

On a click, send the action's `message` **as is** as the next message, and disable the block. Claude answers it with
the usual block (`cadreSheets`, `wordClouds`, `userVotes`, `disqusBlockChoices`…). See
[`chat-user-command.md`](chat-user-command.md).

## 5. `/forum @name` → `forumActions`

New in `2026-12-01-5`. The same idea for a forum. The block holds:

```ts
export type ForumActionsBlock = {
   forumId: string;            // "preshaz-1"
   name: string;               // "Présház"
   deactivated: boolean;       // ingestion paused → show a "szünetel" badge
   forum: WatchedForum | null; // GET /api/watched-forums/{disqusId}: colours and icon for the card
   actions: ForumAction[];
};

export type ForumAction = {
   id: 'activityGraph1' | 'activityGraph7' | 'lastActiveUsers' | 'lastComments' | 'lastRegorings' | 'newestThreads';
   group: 'activity' | 'comments' | 'threads';
   label: string;
   message: string;
   command: ChatCommand | null; // ← new compared with UserAction
};
```

| Group | Heading | Actions | Answered with |
|-------|---------|---------|---------------|
| `activity` | Aktivitás | Aktivitási gráf (1 / 7 nap) | `forumActivities` (Claude) |
| | | Legutóbb aktív felhasználók | `lastActiveUsers` (**no Claude**, via `command`) |
| `comments` | Kommentek | Utolsó kommentek, Utolsó regorozások | `commentSearches`, `regoringSearches` (Claude) |
| `threads` | Szálak | Legújabb szálak | `threads` (Claude) |

**The one difference from `/user`:** an action may carry a `command`. Send it together with the message:

```ts
this.chat.send(action.message, conversationId, action.command ?? undefined)
```

Use the forum's `visualData` (`backgroundColor`, `foregroundColor`, `icon`) for the card, as the forum list does.
See [`chat-forum-command.md`](chat-forum-command.md).

## 6. `/last_active_users`, `/last_active_threads` → parameter blocks

Before, Claude wrote a table. Now the answer is a block with **parameters only**, and the UI loads the list:

| Block | Load from | Reuse |
|-------|-----------|-------|
| `lastActiveUsers` `{ forumId, count }` | `GET /api/users/recent-user-activity?forumId=&limit=` (leave out `forumId` when null) | The existing recent activity view; names from `GET /api/users/{userId}` |
| `lastActiveThreads` `{ hours, count, search }` | `GET /api/threads?hours=&limit=&search=` (leave out `search` when null) | The existing thread list |

These lists are **relative to now**: a reopened conversation shows the current list. Mark it (*most*) and offer a
*Frissítés* button. See [`chat-activity-commands.md`](chat-activity-commands.md).

## Follow-up questions

Every command turn is stored in the conversation history with the picked user or forum. A typed follow-up ("és mit
írt ma?", "és ma mi volt ott?", "ki a legaktívabb?") goes to Claude as usual and refers to that pick. No UI work is
needed for this.

## Checklist

- [ ] `ChatResponse` has the seven new arrays; every read uses `?? []`.
- [ ] `userVotesReceived` and `userVoteBalances` load and render.
- [ ] `userChoices` shows the candidates and sends `reply` as is.
- [ ] `/` menu from `GET /api/chat/prompts`, with Hungarian labels.
- [ ] `@` menu: users after 2 characters (debounced), forums at once.
- [ ] `ChatService.send(message, conversationId, command?)`; no `command` without a pick.
- [ ] `userActions` block: grouped buttons, moderation last, sends `message`, disables after a click.
- [ ] `forumActions` block: forum card with colours, *szünetel* badge, grouped buttons, sends `message` **and
      `command`**, disables after a click.
- [ ] `lastActiveUsers` / `lastActiveThreads` load their lists, with *Frissítés*.
- [ ] "Nem találom…" answers render as plain text; "The command could not be run: …" renders as an error.
- [ ] Reopening an old conversation (from before these releases) still renders.
