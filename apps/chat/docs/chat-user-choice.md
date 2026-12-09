# Chat — choosing the user (`userChoices`)

Most chat questions name a user ("Mutasd Jinks káderlapját", "Mit upvote-olt Jinks ma?", "Blokkold Jinks-et").
Claude finds the user with `search_users`, which also matches custom names and other names. Sometimes the name
matches several users, and none of them is clearly the one meant:

- several results match, but none of them exactly, or
- several results match exactly (two users both called "Jinks").

Claude does not guess, and does not ask back in plain text. It sends a **`userChoices`** block, does nothing else with
that name in this turn, and the `text` is only a short question ("Melyik Jinks-re gondolsz?"). The UI shows the
candidates. The user picks one, and the UI sends the pick as the next message. Claude then answers the **original
question** for that user, for example by opening the cadre sheet or attaching the `userVotes` block.

When one user is clearly meant, there is no block and Claude goes ahead.

## A hydrated block

The other blocks ([`userVotes`](chat-user-votes.md), word clouds, heatmaps…) carry only parameters, and the UI loads
their data. This block is **hydrated**: the chat loads every candidate from `GET /api/users/{userId}` before the
answer is sent, so each option carries the full `User`. The UI can show names, label, avatar and status without any
further request.

## `UserChoiceBlock`

New field of [`ChatResponse`](chat.md#chatresponse):

```ts
import { User } from '@app/types/user.type';

export type ChatResponse = {
   // …existing fields…
   /** One block per ambiguous name. Empty array when every user was clear; never null. */
   userChoices: UserChoiceBlock[];
};

export type UserChoiceBlock = {
   /** The name as the user wrote it, in its dictionary form ("Jinks-et" → "Jinks"). For the question label. */
   query: string;
   /** The candidates, most likely first. At least one, at most 10. */
   options: UserChoiceOption[];
};

export type UserChoiceOption = {
   /** Disqus user ID. */
   userId: string;
   /** The most recent Disqus display name. `null` when unknown. */
   displayName: string | null;
   /** The Disqus username (unique on Disqus). `null` when unknown. */
   username: string | null;
   /** The message to send when this option is picked: `displayName / username`. */
   reply: string;
   /** The user, the same object `GET /api/users/{userId}` returns (customName, otherNames, label, status, …). */
   user: User;
};
```

- `reply` is `"{displayName} / {username}"`, for example `"Mr.Jinks / mrjinks"`. When one part is missing, the other
  takes its place, and the user ID is used when both are missing, so the reply always names exactly one user. Send it
  **as is**. Do not build it yourself, so the format stays in one place.
- Candidates the API no longer knows are dropped. When none is left, the whole block is dropped, and the `text` still
  asks the question. Treat a block with a single option the same way: show it, and let the user confirm.
- The `users` list does not repeat the candidates.

Example `done` payload for "Mutasd Jinks káderlapját" when two users are called Jinks:

```json
{
  "conversationId": "0aa1…",
  "text": "Melyik Jinks-re gondolsz?",
  "users": [], "comments": [], "threads": [],
  "userImages": [], "cadreSheets": [], "wordClouds": [], "slidingWordClouds": [], "heatmaps": [],
  "commentSearches": [], "regoringSearches": [], "forumActivities": [],
  "backfillChoices": [], "disqusBlockChoices": [],
  "userChoices": [{
    "query": "Jinks",
    "options": [
      { "userId": "12345", "displayName": "Mr.Jinks", "username": "mrjinks", "reply": "Mr.Jinks / mrjinks", "user": { "userId": "12345", "customName": "Jinks", "…": "…" } },
      { "userId": "67890", "displayName": "Jinks", "username": "jinks_hu", "reply": "Jinks / jinks_hu", "user": { "userId": "67890", "…": "…" } }
    ]
  }],
  "userVotes": [], "userVotesReceived": [], "userVoteBalances": [],
  "stopReason": "end_turn",
  "summary": "Jinks káderlapja"
}
```

## The UI flow

1. Show the answer `text` as usual. It is the question ("Melyik Jinks-re gondolsz?").
2. Below it, show one card or button per option. Name it the usual way: `customName (displayName)`, otherwise the
   matching `otherNames` entry `(displayName)`, otherwise `displayName`. Add `@username` as a second line, and the
   avatar, label and last seen from `user` if you like, so the two are easy to tell apart.
3. When the user picks one, send its `reply` as the **next message of the same conversation** (same
   `conversationId`), as if the user had typed it. Show it in the conversation like any user message.
4. Disable the block once a pick was sent. With several blocks (two ambiguous names in one question), wait until
   every block has a pick, then send the replies together in one message, one per line.

Claude then reads the pair: the part after the slash is the username, and that decides. It answers the original
question for that user in the next turn. That answer carries the usual blocks (for example `cadreSheets`).

The user can also type the pair (or any other name) instead of clicking. That works too, because the reply is
ordinary text.

## Angular example

```ts
import { Component, computed, input, output, signal } from '@angular/core';
import { UserChoiceBlock, UserChoiceOption } from '@app/types/chat.type';

@Component({
   selector: 'app-chat-user-choice',
   standalone: true,
   template: `
      <div class="user-choice">
         @for (option of block().options; track option.userId) {
            <button type="button" [disabled]="sent()" (click)="choose(option)">
               <strong>{{ label(option) }}</strong>
               @if (option.username) { <small>&#64;{{ option.username }}</small> }
            </button>
         }
      </div>
   `,
})
export class ChatUserChoiceComponent {
   public block = input.required<UserChoiceBlock>();
   /** The message to send as the next turn of the same conversation. */
   public chosen = output<string>();

   protected sent = signal(false);

   protected label(option: UserChoiceOption): string {
      const main = option.user.customName
         ?? option.user.otherNames?.find(n => n.toLowerCase().includes(this.block().query.toLowerCase()))
         ?? option.user.otherNames?.[0];
      const disqus = option.displayName ?? option.username ?? option.userId;
      return main && main !== disqus ? `${main} (${disqus})` : disqus;
   }

   protected choose(option: UserChoiceOption): void {
      if (this.sent()) return;
      this.sent.set(true);
      this.chosen.emit(option.reply);
   }
}
```

```html
@for (block of response.userChoices; track block.query) {
   <app-chat-user-choice [block]="block" (chosen)="sendMessage($event)" />
}
```

## How it works (for reference)

- Claude passes `userChoices: [{ query, userIds }]` to `show_results`, with the candidate IDs from `search_users`,
  most likely first. The chat keeps one entry per `query`: a later entry for the same name replaces the earlier one.
  It trims the IDs, drops duplicates, and keeps at most 10.
- At the end of the turn, at the same time as `users` and `comments` are resolved, the chat loads each candidate from
  `GET /api/users/{userId}` (up to 8 at a time). It takes `displayName` / `username` from the user's
  `lastKnownNames` and builds the `reply`.
- The next message (`displayName / username`) is an ordinary user message. The system prompt tells Claude to match
  the username against the `search_users` results it already has, or to search for the username again, and then to
  carry on with the original request.
