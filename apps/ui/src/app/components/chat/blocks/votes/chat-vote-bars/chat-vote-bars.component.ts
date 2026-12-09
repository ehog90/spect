import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import type { VoteBarRow } from '@app/types/vote.type';
import { ChatVoterComponent } from '../../../shared/chat-voter.component';
import { ForumGlyphComponent } from '../../../../forum-glyph/forum-glyph.component';

/**
 * A horizontal bar list of a vote card (authors voted on, voters, forums): name, an up/down bar scaled to the largest
 * row, and the counts. User rows are buttons that open the cadre sheet. On phones the bar moves under the name.
 */
@Component({
   selector: 'regor-chat-vote-bars',
   template: `
      <ul class="cvb-list" role="list" [class.cvb-columns]="columns()">
         @for (row of rows(); track row.key) {
            <li>
               @if ('userId' in row) {
                  <button
                     type="button"
                     class="cvb-row cvb-link"
                     title="Káderlap megnyitása"
                     (click)="userOpened.emit(row.userId)"
                  >
                     <regor-chat-voter
                        class="cvb-name"
                        [userId]="row.userId"
                        [fallback]="row.fallbackName ?? null"
                     />
                     <ng-container *ngTemplateOutlet="bar; context: { $implicit: row }" />
                  </button>
               } @else {
                  <div class="cvb-row">
                     <span class="cvb-name">
                        <regor-forum-glyph class="cvb-glyph" [forumId]="row.forumId" [showFallback]="false" />
                        <span class="cvb-label">{{ row.label }}</span>
                     </span>
                     <ng-container *ngTemplateOutlet="bar; context: { $implicit: row }" />
                  </div>
               }
            </li>
         }
      </ul>
      @if (more() > 0) {
         <p class="cvb-more">+ {{ more() }} további</p>
      }

      <ng-template #bar let-row>
         <span class="cvb-track" aria-hidden="true">
            <span class="cvb-fill cvb-up" [style.width.%]="(row.upvotes / max()) * 100"></span>
            <span class="cvb-fill cvb-down" [style.width.%]="(row.downvotes / max()) * 100"></span>
         </span>
         <span class="cvb-counts">
            @if (showUp()) {
               <span class="cvb-up-text">▲ {{ row.upvotes }}</span>
            }
            @if (showDown()) {
               <span class="cvb-down-text">▼ {{ row.downvotes }}</span>
            }
         </span>
      </ng-template>
   `,
   styleUrl: './chat-vote-bars.component.scss',
   imports: [NgTemplateOutlet, ChatVoterComponent, ForumGlyphComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatVoteBarsComponent {
   public readonly rows = input.required<VoteBarRow[]>();
   public readonly showUp = input(true);
   public readonly showDown = input(true);
   /** Rows not listed: "+ N további". */
   public readonly more = input(0);
   /** Flow the rows into columns on a wide card (a long list that stands alone). */
   public readonly columns = input(false);
   public readonly userOpened = output<string>();

   public readonly max = computed(() =>
      Math.max(1, ...this.rows().map((row) => row.upvotes + row.downvotes)),
   );
}
