import { Component, ElementRef, computed, effect, input, signal, viewChild } from '@angular/core';
import { ThreadUser } from '@app/types/thread.type';
import { formatShare, toCommentShares } from '@helpers/thread-activity.helper';
import { CommentShareVariant, ThreadCommentShareItemComponent } from './thread-comment-share-item.component';

/** Most commenters drawn as their own segment; the rest share one. */
const MAX_SEGMENTS = 20;
/** Commenters that always get a segment, however small their share. */
const MIN_SEGMENTS = 8;
/** Smallest share that earns a segment beyond the first `MIN_SEGMENTS`. */
const MIN_SEGMENT_SHARE = 0.015;
/** Space between two segments, px; must match the gap of `.cs-bar`. */
const SEGMENT_GAP = 3;
/** Narrowest segment holding the name and numbers, px. */
const FULL_SEGMENT_PX = 132;
/** Narrowest segment holding the picture, px. */
const AVATAR_SEGMENT_PX = 32;

/**
 * How the thread's comments are divided among the commenters: one stacked horizontal bar, and below it a card
 * for every commenter.
 */
@Component({
   selector: 'regor-thread-comment-share',
   template: `
      <div class="cs-head">
         <h2 id="cs-title">Kommentek megoszlása</h2>
         <span class="cs-total">{{ shares().length }} kommentelő · {{ total() }} komment</span>
      </div>

      <div class="cs-bar" #bar>
         @if (width()) {
            @for (segment of segments(); track segment.share.userId) {
               <regor-comment-share-item
                  [userId]="segment.share.userId"
                  [share]="segment.share"
                  [variant]="segment.variant"
                  [dimmed]="!!active() && active() !== segment.share.userId"
                  [style.flex-grow]="segment.share.comments"
                  (highlighted)="highlight(segment.share.userId, $event)"
               />
            }
            @if (others(); as o) {
               <div
                  class="cs-others"
                  [class.cs-others--dim]="!!active()"
                  [style.flex-grow]="o.comments"
                  [title]="o.count + ' további kommentelő: ' + o.percent + ', ' + o.comments + ' komment'"
               >
                  @if (o.labelled) {
                     <b>+{{ o.count }}</b>
                     <span>{{ o.percent }}</span>
                  }
               </div>
            }
         }
      </div>

      <ul class="cs-list">
         @for (share of shares(); track share.userId) {
            <li>
               <regor-comment-share-item
                  variant="row"
                  [userId]="share.userId"
                  [share]="share"
                  [meter]="share.share / shares()[0].share"
                  [dimmed]="!!active() && active() !== share.userId"
                  (highlighted)="highlight(share.userId, $event)"
               />
            </li>
         }
      </ul>
   `,
   styleUrls: ['./thread-comment-share.component.scss'],
   imports: [ThreadCommentShareItemComponent],
   host: { role: 'region', 'aria-labelledby': 'cs-title' },
})
export class ThreadCommentShareComponent {
   public readonly users = input.required<ThreadUser[]>();

   public readonly shares = computed(() => toCommentShares(this.users()));
   public readonly total = computed(() => this.shares().reduce((sum, s) => sum + s.comments, 0));
   /** The highlighted commenter. */
   public readonly active = signal<string | null>(null);

   private readonly bar = viewChild.required<ElementRef<HTMLElement>>('bar');
   public readonly width = signal(0);

   private readonly segmentCount = computed(() => {
      const shares = this.shares();
      const large = shares.filter((s) => s.share >= MIN_SEGMENT_SHARE).length;
      const count = Math.min(MAX_SEGMENTS, Math.max(MIN_SEGMENTS, large));
      // A single leftover commenter gets their own segment rather than a "+1".
      return shares.length <= count + 1 ? shares.length : count;
   });
   /** Width of the bar left for the segments, without the gaps between them, px. */
   private readonly drawable = computed(() => {
      const items = this.segmentCount() + (this.shares().length > this.segmentCount() ? 1 : 0);
      return this.width() - SEGMENT_GAP * Math.max(0, items - 1);
   });
   public readonly segments = computed(() =>
      this.shares()
         .slice(0, this.segmentCount())
         .map((share) => ({ share, variant: this.variantFor(share.share * this.drawable()) })),
   );
   public readonly others = computed(() => {
      const rest = this.shares().slice(this.segmentCount());
      if (!rest.length) {
         return null;
      }
      const share = rest.reduce((sum, s) => sum + s.share, 0);
      return {
         count: rest.length,
         comments: rest.reduce((sum, s) => sum + s.comments, 0),
         percent: formatShare(share),
         labelled: share * this.drawable() >= 2 * AVATAR_SEGMENT_PX,
      };
   });
   constructor() {
      effect((onCleanup) => {
         const observer = new ResizeObserver(([entry]) => this.width.set(Math.floor(entry.contentRect.width)));
         observer.observe(this.bar().nativeElement);
         onCleanup(() => observer.disconnect());
      });
   }

   public highlight(userId: string, over: boolean) {
      this.active.set(over ? userId : null);
   }

   private variantFor(px: number): CommentShareVariant {
      if (px >= FULL_SEGMENT_PX) {
         return 'full';
      }
      return px >= AVATAR_SEGMENT_PX ? 'avatar' : 'bare';
   }
}
