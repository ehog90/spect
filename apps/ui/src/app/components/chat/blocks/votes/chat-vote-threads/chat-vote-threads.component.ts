import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { VotedThread } from '@app/types/vote.type';
import { ForumGlyphComponent } from '../../../../forum-glyph/forum-glyph.component';

/** The threads of a vote card: title (opens the thread view), counts and a link to the original page. */
@Component({
   selector: 'regor-chat-vote-threads',
   template: `
      <ul class="cvt-list" role="list">
         @for (thread of threads(); track thread.threadId) {
            <li>
               <a
                  class="cvt-thread"
                  [routerLink]="['/thread-view']"
                  [queryParams]="{ threadId: thread.threadId }"
               >
                  @if (thread.forumId) {
                     <regor-forum-glyph class="cvt-glyph" [forumId]="thread.forumId" />
                  }
                  <span class="cvt-title">{{ thread.threadName || thread.threadId }}</span>
                  <span class="cvt-counts">
                     @if (showUp()) {
                        <span class="cvt-up">▲ {{ thread.upvotes }}</span>
                     }
                     @if (showDown()) {
                        <span class="cvt-down">▼ {{ thread.downvotes }}</span>
                     }
                  </span>
               </a>
               @if (thread.threadLink) {
                  <a
                     class="cvt-ext"
                     [href]="thread.threadLink"
                     target="_blank"
                     rel="noopener noreferrer"
                     title="Eredeti oldal"
                     aria-label="Eredeti oldal"
                  >
                     <fa-icon [icon]="['fas', 'arrow-up-right-from-square']" />
                  </a>
               }
            </li>
         }
      </ul>
   `,
   styleUrl: './chat-vote-threads.component.scss',
   imports: [RouterLink, FaIconComponent, ForumGlyphComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatVoteThreadsComponent {
   public readonly threads = input.required<VotedThread[]>();
   public readonly showUp = input(true);
   public readonly showDown = input(true);
}
