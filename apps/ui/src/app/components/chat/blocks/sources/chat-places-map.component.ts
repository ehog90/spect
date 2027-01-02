import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { ChatPlacesMap } from '@app/types/chat.type';
import type { Comment } from '@app/types/comment.type';
import { PlacesPanelComponent } from '@components/common/places-map/places-panel.component';
import { formatRadius, precisionRadius } from '@helpers/comment-places.helper';
import { formatHours } from '@helpers/hour-steps.helper';
import { CommentDataService } from '@services/data/comment-data.service';
import { ThreadDataService } from '@services/data/thread-data.service';
import { Observable, of } from 'rxjs';
import { ChatBlockBase } from '../../shared/chat-block/chat-block-base';
import { ChatBlockComponent } from '../../shared/chat-block/chat-block.component';
import { ChatBlockFullDirective } from '../../shared/chat-block/chat-block-views.directive';

/**
 * A `placesMaps` block of a chat answer: the places the AI pipeline found in the comments of a thread, of a user or
 * of the forums of a period, loaded from the backend and drawn with the map of the thread page and the cadre sheet
 * (`regor-places-panel`). Nothing is geocoded here or in the chat. Loaded only once the block is active.
 */
@Component({
   selector: 'regor-chat-places-map',
   template: `
      @let b = block();
      <regor-chat-block
         [ctx]="ctx()"
         kind="Térkép"
         icon="map-location-dot"
         [userId]="b.userId"
         [forumId]="b.forumIds.length === 1 ? b.forumIds[0] : null"
         [subtitle]="subtitle()"
         [loading]="places.isLoading()"
      >
         <ng-template chatBlockFull>
            <div class="cpm-body">
               @if (places.error()) {
                  <p class="cpm-state">
                     <fa-icon [icon]="['fas', 'triangle-exclamation']" />Nem sikerült betölteni a helyeket.
                  </p>
               } @else if (places.isLoading() && !comments().length) {
                  <div class="cpm-placeholder" aria-hidden="true"></div>
               } @else if (comments().length) {
                  <p class="cpm-total">{{ placeCount() }} hely {{ comments().length }} kommentből</p>
                  <regor-places-panel
                     [comments]="comments()"
                     [label]="'Helyek: ' + subtitle()"
                     [kmlName]="'Helyek: ' + subtitle()"
                     kmlFile="helyek"
                  />
               } @else if (places.hasValue()) {
                  <p class="cpm-state">
                     <fa-icon [icon]="['fas', 'map-location-dot']" />Ezekben a kommentekben nincs megtalált hely.
                  </p>
               }
            </div>
         </ng-template>
      </regor-chat-block>
   `,
   styles: `
      :host {
         display: block;
         min-width: 0;
         --places-map-height: clamp(16rem, 48vh, 28rem);
      }

      .cpm-placeholder {
         height: var(--places-map-height);
         border-radius: 0.8rem;
         background: rgba(var(--bs-primary-rgb), 0.05);
      }

      .cpm-total {
         margin: 0 0 0.5rem;
         font-size: 0.8rem;
         opacity: 0.75;
      }

      .cpm-state {
         display: flex;
         align-items: center;
         gap: 0.5rem;
         margin: 0;
         padding: 1rem;
         font-size: 0.82rem;
         font-weight: 600;
         opacity: 0.7;
      }
   `,
   imports: [FaIconComponent, PlacesPanelComponent, ChatBlockComponent, ChatBlockFullDirective],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatPlacesMapComponent extends ChatBlockBase<ChatPlacesMap> {
   private readonly commentData = inject(CommentDataService);
   private readonly threadData = inject(ThreadDataService);

   protected readonly places = rxResource({
      params: () => (this.enabled() ? { block: this.block(), tick: this.ctx().refreshTick() } : undefined),
      stream: ({ params }) => (params ? this.load(params.block) : of<Comment[]>([])),
   });

   protected readonly comments = computed(() => (this.places.hasValue() ? this.places.value() : []));
   protected readonly placeCount = computed(
      () => this.comments().reduce((sum, c) => sum + (c.geo?.places.filter((p) => p.geocoded).length ?? 0), 0),
   );

   protected readonly subtitle = computed(() => {
      const b = this.block();
      const radius = precisionRadius(b.minZoom || null);
      const precision = radius === null ? '' : `, legalább ${formatRadius(radius)}`;
      if (b.threadId) return `a thread kommentjei${precision}`;
      if (b.userId) return `utolsó ${b.limit ?? 50} helyet említő komment${precision}`;
      const period = `elmúlt ${formatHours(b.lastHours ?? 24)}`;
      return (b.forumIds.length > 1 ? `${b.forumIds.length} fórum, ${period}` : period) + precision;
   });

   private load(block: ChatPlacesMap): Observable<Comment[]> {
      const minZoom = block.minZoom ?? 0;
      if (block.threadId) return this.threadData.getThreadPlaces(block.threadId, minZoom);
      if (block.userId) return this.commentData.getUserLocatedComments(block.userId, block.limit ?? 50, minZoom);
      return this.commentData.getLocatedComments(block.lastHours ?? 24, block.forumIds, block.limit ?? undefined, minZoom);
   }
}
