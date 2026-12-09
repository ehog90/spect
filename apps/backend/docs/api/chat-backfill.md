# Chat — backfill

Users can start a backfill from the chat ([`POST /api/chat`](chat.md)). There are two kinds:

| Kind       | What it does | Started by |
|------------|--------------|------------|
| `comments` | The comment broker fetches the comments of the watched forums from the last N hours again. | `start_comment_backfill` |
| `users`    | The user worker refreshes the users whose data was not updated in the last N hours. | `start_user_backfill` |

Both only **start** the run. The chat answers as soon as the run has started, and the answer says that it started,
never that it finished.

What the UI has to do depends on whether the user said which kind they want:

- **The kind is named** ("Indíts komment backfillt 24 órára", "Frissítsd a felhasználókat az elmúlt 48 órából"):
  Claude starts it at once. The UI only shows the `tool` events and the answer text. There is no block.
- **The kind is not named** ("Indíts backfillt", "Backfill 12 órára"): nothing is started. The `done` event carries
  a [`backfillChoices`](#backfillchoiceblock) block. The UI asks the user to choose and sends the choice back as the
  next message.
- **The hours are missing but the kind is named:** Claude asks for the hours in the answer text. There is no block.

## `BackfillChoiceBlock`

New field of [`ChatResponse`](chat.md#chatresponse):

```ts
export type ChatResponse = {
   // …existing fields…
   /** At most one block. Empty array when there is nothing to choose; never null. */
   backfillChoices: BackfillChoiceBlock[];
};

export type BackfillChoiceBlock = {
   /** The hours the user named (1-8760). `null` when none was named: ask for it as well. */
   hours: number | null;
   /** The kinds to offer, currently always both. */
   options: ('comments' | 'users')[];
};
```

Example `done` payload for "Indíts backfillt 12 órára":

```json
{
  "conversationId": "0aa1…",
  "text": "Melyik backfillt indítsam 12 órára: a kommentekét vagy a felhasználókét?",
  "users": [], "comments": [], "threads": [],
  "userImages": [], "cadreSheets": [], "wordClouds": [], "slidingWordClouds": [], "heatmaps": [],
  "commentSearches": [], "regoringSearches": [], "forumActivities": [],
  "backfillChoices": [{ "hours": 12, "options": ["comments", "users"] }],
  "stopReason": "end_turn"
}
```

## The UI flow

1. Show the answer `text` as usual. It is the question ("Melyik backfillt indítsam…?").
2. Below it, show one button per entry of `options`:
   - `comments`: **Kommentek**
   - `users`: **Felhasználók**
3. When `hours` is `null`, also show a number input for the hours (whole hours, 1-8760). Keep the buttons disabled
   until the value is valid. When `hours` is set, show it (for example "12 óra"); the user may change it.
4. When the user picks one, send it as the **next message of the same conversation** (same `conversationId`), as
   if the user had typed it:

   | Choice     | Message to send |
   |------------|-----------------|
   | `comments` | `Komment backfill {hours} órára` |
   | `users`    | `Felhasználói backfill {hours} órára` |

   Show this message in the conversation like any user message.
5. Disable the block once a choice was sent, so the same backfill is not started twice. The block belongs only to
   the answer that carried it; a later answer without it does not remove it from history, but it stays disabled.

Claude then starts the chosen backfill and answers in the next turn.

The chat starts nothing for the block itself. Do not call a backfill endpoint from the UI for it: the user backfill
has no HTTP endpoint, only the chat (through the MCP server) can start it.

## Tool events

The turn that starts a backfill sends these [`tool` events](chat-tool-events.md):

| `name` | Suggested label | Notes |
|--------|-----------------|-------|
| `start_comment_backfill` | Starting the comment backfill | `succeeded` follows almost at once. `failed` when a comment backfill is already running. |
| `start_user_backfill` | Starting the user backfill | `succeeded` follows almost at once. |

`succeeded` means that the run **started**, not that it finished. A `failed` tool does not fail the turn: Claude
explains the problem in the answer text.

## What the answer can say

- **Started:** "Elindítottam a komment backfillt az elmúlt 12 órára."
- **A comment backfill is already running:** the broker accepts one at a time, so no new run starts, and the text
  says so. The UI needs to do nothing.
- **Hours capped:** the broker covers at most its comment cache window. When the user asked for more, the text
  says which period is actually covered.
- **User backfill while one runs:** a new user backfill cancels the running one and starts over. The text does not
  warn about this, so warn the user in the UI if you want to.

## Following progress

The chat does not report progress. Use the existing sources:

- Comment backfill: the `backfill_progress` Kafka topic, or the broker's `GET /backfill/status`. The UI's Caddy
  route `/api/backfill/*` rewrites to `/backfill/backfill/*`, so it does not reach the status route; it needs its
  own route if the UI wants to poll it.
- User backfill: `GET /api/outdated-users-snapshots` and `GET /api/outdated-users-snapshots/highcharts`.

## Angular example

A component for the block. `send` is the chat's send function (for example `ChatService.send` in
[`chat.md`](chat.md#angular-example)), called with the current `conversationId`.

```ts
import { Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BackfillChoiceBlock } from '@app/types/chat.type';

type BackfillKind = BackfillChoiceBlock['options'][number];

const LABELS: Record<BackfillKind, string> = {
   comments: 'Kommentek',
   users: 'Felhasználók',
};

const MESSAGES: Record<BackfillKind, (hours: number) => string> = {
   comments: (hours) => `Komment backfill ${hours} órára`,
   users: (hours) => `Felhasználói backfill ${hours} órára`,
};

@Component({
   selector: 'app-chat-backfill-choice',
   standalone: true,
   imports: [FormsModule],
   template: `
      <div class="backfill-choice">
         <label>
            Órák száma
            <input type="number" min="1" max="8760" step="1" [ngModel]="hours()" (ngModelChange)="hours.set($event)"
                   [disabled]="sent()" />
         </label>
         @for (option of block().options; track option) {
            <button type="button" [disabled]="!valid() || sent()" (click)="choose(option)">
               {{ labels[option] }}
            </button>
         }
      </div>
   `,
})
export class ChatBackfillChoiceComponent {
   public block = input.required<BackfillChoiceBlock>();
   /** The message to send as the next turn of the same conversation. */
   public chosen = output<string>();

   protected labels = LABELS;
   protected hours = signal<number | null>(null);
   protected sent = signal(false);
   protected valid = computed(() => {
      const hours = this.hours();
      return hours !== null && Number.isInteger(hours) && hours >= 1 && hours <= 8760;
   });

   public ngOnInit(): void {
      this.hours.set(this.block().hours);
   }

   protected choose(option: BackfillKind): void {
      if (!this.valid() || this.sent()) return;
      this.sent.set(true);
      this.chosen.emit(MESSAGES[option](this.hours()!));
   }
}
```

Use it under the answer:

```html
@for (block of response.backfillChoices; track $index) {
   <app-chat-backfill-choice [block]="block" (chosen)="sendMessage($event)" />
}
```

where `sendMessage` adds the text as a user message and sends it with the conversation's `conversationId`.
