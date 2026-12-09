# Chat — Disqus block

Users can block a user on Disqus, or lift the block, from the chat ([`POST /api/chat`](chat.md)). A block has a type
that sets how long it lasts:

| Type     | Period |
|----------|--------|
| `SMALL`  | 1 day |
| `MEDIUM` | 1 week |
| `LARGE`  | 1 month |
| `MEGA`   | indefinite |

| Action | Started by |
|--------|------------|
| Block (or replace the block of) a user | `set_disqus_block` |
| Lift the block of a user | `lift_disqus_block` |

Blocking an already blocked user replaces the block and restarts the period. The owner's profile cannot be blocked.
The chat works with the Disqus user ID of the user; Claude finds it from a name itself.

What the UI has to do depends on whether the user said the block type:

- **The type is named** ("Blokkold Jinks-et egy hétre", "Jinks legyen MEGA blokkban"): Claude blocks at once. The UI
  only shows the `tool` events and the answer text. There is no block.
- **The type is not named** ("Blokkold Jinks-et"): nothing is blocked. The `done` event carries a
  [`disqusBlockChoices`](#disqusblockchoiceblock) block. The UI asks the user to choose and sends the choice back as
  the next message.
- **Lifting a block** ("Oldd fel Jinks blokkját"): Claude lifts it at once. There is no block and nothing to choose.

## `DisqusBlockChoiceBlock`

New field of [`ChatResponse`](chat.md#chatresponse):

```ts
export type ChatResponse = {
   // …existing fields…
   /** At most one block. Empty array when there is nothing to choose; never null. */
   disqusBlockChoices: DisqusBlockChoiceBlock[];
};

export type DisqusBlockChoiceBlock = {
   /** Disqus user ID of the user to block. */
   userId: string;
   /** The types to offer, currently always all four, in this order. */
   options: ('SMALL' | 'MEDIUM' | 'LARGE' | 'MEGA')[];
};
```

The block holds only the ID, not the name. The answer `text` names the user ("Meddig blokkoljam Jinks-et: egy napra,
egy hétre, egy hónapra vagy határozatlan ideig?"); if the UI wants to show the name next to the buttons, it already
has it from the `users` of the conversation or can load it by ID.

Example `done` payload for "Blokkold Jinks-et":

```json
{
  "conversationId": "0aa1…",
  "text": "Meddig blokkoljam Jinks-et: egy napra, egy hétre, egy hónapra vagy határozatlan ideig?",
  "users": [], "comments": [], "threads": [],
  "userImages": [], "cadreSheets": [], "wordClouds": [], "slidingWordClouds": [], "heatmaps": [],
  "commentSearches": [], "regoringSearches": [], "forumActivities": [],
  "backfillChoices": [],
  "disqusBlockChoices": [{ "userId": "12345", "options": ["SMALL", "MEDIUM", "LARGE", "MEGA"] }],
  "stopReason": "end_turn"
}
```

## The UI flow

1. Show the answer `text` as usual. It is the question ("Meddig blokkoljam…?").
2. Below it, show one button per entry of `options`:

   | `options` entry | Button |
   |-----------------|--------|
   | `SMALL`  | **1 nap** |
   | `MEDIUM` | **1 hét** |
   | `LARGE`  | **1 hónap** |
   | `MEGA`   | **Határozatlan ideig** |

3. When the user picks one, send it as the **next message of the same conversation** (same `conversationId`), as if
   the user had typed it:

   `Disqus blokk {type} a(z) {userId} felhasználónak`

   For example `Disqus blokk MEDIUM a(z) 12345 felhasználónak`. Show this message in the conversation like any user
   message.
4. Disable the block once a choice was sent, so the same block is not applied twice. The block belongs only to the
   answer that carried it; a later answer without it does not remove it from history, but it stays disabled.

Claude then calls `set_disqus_block` and answers in the next turn.

The chat blocks nothing for the block itself. The UI has no HTTP endpoint for the Disqus block: `/api/users` does not
proxy the user worker's `disqus-block` routes, so only the chat (through the MCP server) can set or lift a block.

## Tool events

The turn that blocks or unblocks sends these [`tool` events](chat-tool-events.md):

| `name` | Suggested label | Notes |
|--------|-----------------|-------|
| `set_disqus_block` | Blocking the user on Disqus | `failed` when the user is the owner (the owner's profile cannot be blocked) or the user worker refuses the request. |
| `lift_disqus_block` | Lifting the Disqus block | |

A `failed` tool does not fail the turn: Claude explains the problem in the answer text.

## What the answer can say

- **Blocked:** "Blokkoltam Jinks-et egy hétre."
- **Replaced:** blocking an already blocked user replaces the block and restarts the period. The text says what the
  new block is; the UI needs to do nothing.
- **Owner's profile:** the tool fails, and the text says that the owner's profile cannot be blocked. No block was set.
- **Lifted:** "Feloldottam Jinks Disqus blokkját."

The text states the period, never an exact expiry time. The block expires on its own: the user worker lifts it when the
period is over, so the UI does not need to do anything then either.

## Following the block

The chat does not report the state of the block later, and there is no `/api` endpoint to read it. The block is part
of the user data (`disqusBlocked`); the user worker publishes `disqus-block:{userId}:{type}` and
`disqus-unblock:{userId}` on the `spect:disqus-block-changed` Redis channel when it changes. To see whether a user is
blocked, ask the chat.

## Angular example

A component for the block. `chosen` emits the message to send; the parent sends it with the current `conversationId`
(for example with `ChatService.send` in [`chat.md`](chat.md#angular-example)).

```ts
import { Component, input, output, signal } from '@angular/core';
import { DisqusBlockChoiceBlock } from '@app/types/chat.type';

type DisqusBlockType = DisqusBlockChoiceBlock['options'][number];

const LABELS: Record<DisqusBlockType, string> = {
   SMALL: '1 nap',
   MEDIUM: '1 hét',
   LARGE: '1 hónap',
   MEGA: 'Határozatlan ideig',
};

@Component({
   selector: 'app-chat-disqus-block-choice',
   standalone: true,
   template: `
      <div class="disqus-block-choice">
         @for (option of block().options; track option) {
            <button type="button" [disabled]="sent()" (click)="choose(option)">
               {{ labels[option] }}
            </button>
         }
      </div>
   `,
})
export class ChatDisqusBlockChoiceComponent {
   public block = input.required<DisqusBlockChoiceBlock>();
   /** The message to send as the next turn of the same conversation. */
   public chosen = output<string>();

   protected labels = LABELS;
   protected sent = signal(false);

   protected choose(option: DisqusBlockType): void {
      if (this.sent()) return;
      this.sent.set(true);
      this.chosen.emit(`Disqus blokk ${option} a(z) ${this.block().userId} felhasználónak`);
   }
}
```

Use it under the answer:

```html
@for (block of response.disqusBlockChoices; track $index) {
   <app-chat-disqus-block-choice [block]="block" (chosen)="sendMessage($event)" />
}
```

where `sendMessage` adds the text as a user message and sends it with the conversation's `conversationId`.
