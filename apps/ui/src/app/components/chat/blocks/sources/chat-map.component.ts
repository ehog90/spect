import { ChangeDetectionStrategy, Component, ViewEncapsulation, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { of } from 'rxjs';
import { CommentDataService } from '@services/data/comment-data.service';
import { CompactCommentComponent } from '../../../common/compact-comment/compact-comment.component';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { Comment } from '@app/types/comment.type';
import type { MapBlock } from '@app/types/chat.type';
import { downloadKml } from '@helpers/comment-places.helper';
import { PlacesMapComponent } from '@components/common/places-map/places-map.component';
import { ChatBlockBase } from '../../shared/chat-block/chat-block-base';
import { ChatBlockComponent } from '../../shared/chat-block/chat-block.component';
import { ChatBlockCompactDirective, ChatBlockFullDirective } from '../../shared/chat-block/chat-block-views.directive';

/** Comments listed under the map before "még N". */
const COMMENTS_PREVIEW = 3;

/**
 * The `maps` block of a chat answer: the places on a map (`regor-places-map`), the comments they were mentioned in,
 * and a KML export. A marker's popup links to the comment card. Drawn only once the block is active.
 */
@Component({
   selector: 'regor-chat-map',
   template: `
      @let b = block();
      <regor-chat-block
         [ctx]="ctx()"
         kind="Háromszögelés"
         icon="draw-polygon"
         [subtitle]="b.markers.length === 1 ? b.markers[0].label : b.markers.length + ' hely'"
         [refreshable]="false"
      >
         <ng-template chatBlockFull>
            <regor-places-map
               [markers]="b.markers"
               [comments]="comments()"
               [users]="ctx().users()"
               [active]="enabled()"
               [commentLinks]="true"
               label="Háromszögelés"
               (commentOpened)="showComment($event)"
            />
            @if (visibleComments().length > 0) {
               <ul class="cm-comments" role="list" aria-label="Kommentek">
                  @for (comment of visibleComments(); track comment.commentBody.disqusId) {
                     <li [id]="commentElementId(comment.commentBody.disqusId)">
                        <regor-compact-comment [comment]="comment" />
                     </li>
                  }
               </ul>
               @if (hiddenComments() > 0) {
                  <button type="button" class="cm-more" (click)="showAllComments.set(true)">
                     még {{ hiddenComments() }} komment
                  </button>
               }
            }
            <button type="button" class="cm-export" (click)="exportKml()" title="Letöltés KML-ként, Google Earth-be importálható">
               <fa-icon [icon]="['fas', 'earth-europe']" />Google Earth (KML)
            </button>
         </ng-template>
         <ng-template chatBlockCompact>
            <div class="cm-split">
               <regor-places-map
                  [markers]="b.markers"
                  [comments]="comments()"
                  [users]="ctx().users()"
                  [active]="enabled()"
                  [commentLinks]="true"
                  label="Háromszögelés"
                  (commentOpened)="showComment($event)"
               />
               @if (comments().length > 0) {
                  <div class="cm-side">
                     <ul class="cm-mini" role="list" aria-label="Kommentek">
                        @for (comment of miniComments(); track comment.commentBody.disqusId) {
                           <li class="cm-mini-row">
                              <span class="cm-mini-author">{{ comment.commentBody.author.displayName }}</span>
                              <span class="cm-mini-text">{{ snippet(comment) }}</span>
                           </li>
                        }
                     </ul>
                     @if (miniHidden() > 0) {
                        <button type="button" class="cm-more" (click)="showAllComments.set(true)">
                           még {{ miniHidden() }} komment
                        </button>
                     }
                  </div>
               }
            </div>
         </ng-template>
      </regor-chat-block>
   `,
   styles: `
      regor-chat-map {
         display: block;
         min-width: 0;

         .cm-split {
            display: grid;
            gap: 0.7rem;
            grid-template-columns: minmax(0, 1fr);

            @media (min-width: 900px) {
               grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
               align-items: start;
            }
         }

         .cm-side {
            min-width: 0;
            max-height: clamp(16rem, 45vh, 26rem);
            overflow-y: auto;
         }

         .cm-mini {
            display: flex;
            flex-direction: column;
            gap: 0.2rem;
            margin: 0;
            padding: 0;
            list-style: none;
         }

         .cm-mini-row {
            display: flex;
            align-items: baseline;
            gap: 0.5rem;
            min-width: 0;
            padding: 0.3rem 0.5rem;
            border-radius: 0.6rem;
            background: rgba(var(--bs-primary-rgb), 0.06);
            font-size: 0.8rem;
         }

         .cm-mini-author {
            flex: 0 0 auto;
            max-width: 40%;
            overflow: hidden;
            font-weight: 750;
            text-overflow: ellipsis;
            white-space: nowrap;
         }

         .cm-mini-text {
            flex: 1 1 auto;
            min-width: 0;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            opacity: 0.8;
         }

         .cm-comments {
            display: flex;
            flex-direction: column;
            gap: 0.6rem;
            margin: 0.7rem 0 0;
            padding: 0;
            list-style: none;
         }

         .cm-more {
            margin-top: 0.5rem;
            padding: 0;
            border: 0;
            background: none;
            color: var(--bs-primary);
            font-size: 0.8rem;
            font-weight: 700;
            cursor: pointer;
         }

         .cm-export {
            display: inline-flex;
            align-items: center;
            gap: 0.45rem;
            margin-top: 0.6rem;
            padding: 0.35rem 0.8rem;
            border-radius: 0.6rem;
            border: 1px solid rgba(var(--bs-primary-rgb), 0.4);
            background: none;
            color: var(--bs-primary);
            font-size: 0.82rem;
            font-weight: 600;
            cursor: pointer;
         }
      }
   `,
   encapsulation: ViewEncapsulation.None,
   imports: [FaIconComponent, CompactCommentComponent, PlacesMapComponent, ChatBlockComponent, ChatBlockFullDirective, ChatBlockCompactDirective],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatMapComponent extends ChatBlockBase<MapBlock> {
   private readonly commentData = inject(CommentDataService);

   // #region Comments

   /**
    * The comments the markers point at. The answer no longer carries them: the ids of the markers are loaded here in
    * one request. Older answers still have them in the answer's `comments`, which are used without a request.
    */
   private readonly commentIds = computed(() => {
      const listed = this.ctx().mapCommentIds();
      if (listed.length > 0) return listed;
      return [...new Set(this.block().markers.flatMap((m) => (m.commentId ? [m.commentId] : [])))];
   });

   private readonly loaded = rxResource({
      params: () => {
         if (!this.enabled()) return undefined;
         const have = new Set(this.ctx().comments().map((c) => c.commentBody.disqusId));
         const ids = this.commentIds().filter((id) => !have.has(id));
         return ids.length > 0 ? { ids, tick: this.ctx().refreshTick() } : undefined;
      },
      stream: ({ params }) => (params ? this.commentData.getCommentsByIds(params.ids) : of([])),
   });

   /** In the order of the ids (the markers'). */
   protected readonly comments = computed(() => {
      const byId = new Map(
         [...this.ctx().comments(), ...(this.loaded.value() ?? [])].map((c) => [c.commentBody.disqusId, c] as const),
      );
      return this.commentIds().flatMap((id) => byId.get(id) ?? []);
   });

   protected readonly showAllComments = signal(false);
   protected readonly visibleComments = computed(() =>
      this.showAllComments() ? this.comments() : this.comments().slice(0, COMMENTS_PREVIEW),
   );
   protected readonly hiddenComments = computed(() => this.comments().length - this.visibleComments().length);

   protected readonly miniComments = computed(() =>
      this.showAllComments() ? this.comments() : this.comments().slice(0, COMMENTS_PREVIEW),
   );
   protected readonly miniHidden = computed(() => this.comments().length - this.miniComments().length);

   /** How a comment starts, as plain text on one line. */
   protected snippet(comment: Comment): string {
      return (comment.commentBody.message?.raw ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
   }

   protected commentElementId(commentId: string): string {
      return `${this.ctx().bodyId}-comment-${commentId}`;
   }

   // #endregion Comments

   /** Downloads the places as a KML file, which Google Earth imports. */
   protected exportKml(): void {
      downloadKml(this.block().markers, this.block().markers[0]?.label ?? 'Háromszögelés', 'haromszogeles.kml');
   }

   /** Scrolls to the comment's card under the map. */
   protected showComment(commentId: string): void {
      this.showAllComments.set(true);
      // The folded-away cards are drawn on the next change detection.
      setTimeout(() =>
         document
            .getElementById(this.commentElementId(commentId))
            ?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
      );
   }
}
