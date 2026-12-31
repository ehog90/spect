import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { CompactCommentComponent } from '@components/common/compact-comment/compact-comment.component';
import { PlacesMapComponent } from '@components/common/places-map/places-map.component';
import { commentMarkers, downloadKml } from '@helpers/comment-places.helper';
import { ThreadDataService } from '@services/data/thread-data.service';

/**
 * The places named in the thread's comments on one map. A comment is shown below the map only once one of its places
 * is clicked. Hidden while the thread has none (its forum has no geolocation, or nobody named a place).
 */
@Component({
   selector: 'regor-thread-places',
   template: `
      @if (comments().length > 0) {
         <section aria-labelledby="tp-title">
            <div class="tp-head">
               <h2 id="tp-title"><fa-icon [icon]="['fas', 'map-location-dot']" /> Helyek</h2>
               <span class="tp-total">{{ markers().length }} hely · {{ comments().length }} komment</span>
            </div>
            <regor-places-map
               [markers]="markers()"
               [comments]="comments()"
               [commentLinks]="true"
               label="A thread helyei"
               (markerSelected)="select($event.commentId)"
               (commentOpened)="showComment($event)"
            />
            @if (selected(); as comment) {
               <div class="tp-selected" [id]="elementId" aria-live="polite">
                  <regor-compact-comment [comment]="comment" />
                  <button type="button" class="tp-close" (click)="selectedId.set(null)" aria-label="Komment bezárása">
                     <fa-icon [icon]="['fas', 'xmark']" />
                  </button>
               </div>
            }
            <div class="tp-footer">
               @if (!selected()) {
                  <span class="tp-hint">Kattints egy helyre a kommentje megnyitásához.</span>
               }
               <button
                  type="button"
                  class="tp-export"
                  (click)="exportKml()"
                  title="Letöltés KML-ként, Google Earth-be importálható"
               >
                  <fa-icon [icon]="['fas', 'earth-europe']" />Google Earth (KML)
               </button>
            </div>
         </section>
      }
   `,
   styles: `
      :host:has(section) {
         display: block;
         min-width: 0;
         padding: 0.9rem 1rem 1rem;
         border-radius: 1.4rem;
         border: 1px solid color-mix(in srgb, var(--bs-primary) 18%, transparent);
         background: color-mix(in srgb, var(--bs-body-bg) 94%, var(--bs-primary));

         @media (max-width: 575.98px) {
            padding: 0.7rem 0.6rem 0.75rem;
            border-radius: 1rem;
         }
      }

      .tp-head {
         display: flex;
         flex-wrap: wrap;
         align-items: baseline;
         justify-content: space-between;
         gap: 0.2rem 0.75rem;
         margin-bottom: 0.7rem;

         h2 {
            margin: 0;
            font-size: 1.05rem;
            font-weight: 750;
         }
      }

      .tp-total {
         font-size: 0.8rem;
         opacity: 0.7;
         font-variant-numeric: tabular-nums;
      }

      .tp-selected {
         position: relative;
         margin-top: 0.8rem;
         animation: tp-in 0.2s ease-out;
      }

      .tp-close {
         position: absolute;
         top: -0.55rem;
         right: -0.4rem;
         display: grid;
         place-items: center;
         width: 1.8rem;
         height: 1.8rem;
         border: 1px solid color-mix(in srgb, var(--bs-primary) 35%, transparent);
         border-radius: 50%;
         background: var(--bs-body-bg);
         color: inherit;
         cursor: pointer;

         &:hover {
            color: var(--bs-primary);
         }
      }

      .tp-hint {
         font-size: 0.8rem;
         opacity: 0.7;
      }

      @keyframes tp-in {
         from {
            opacity: 0;
            transform: translateY(-0.3rem);
         }
      }

      .tp-footer {
         display: flex;
         flex-wrap: wrap;
         align-items: center;
         justify-content: space-between;
         gap: 0.5rem;
         margin-top: 0.6rem;
      }

      .tp-export {
         display: inline-flex;
         align-items: center;
         gap: 0.45rem;
         margin-left: auto;
         padding: 0.35rem 0.8rem;
         border-radius: 0.6rem;
         border: 1px solid rgba(var(--bs-primary-rgb), 0.4);
         background: none;
         color: var(--bs-primary);
         font-size: 0.82rem;
         font-weight: 600;
         cursor: pointer;
      }
   `,
   imports: [FaIconComponent, CompactCommentComponent, PlacesMapComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ThreadPlacesComponent {
   private readonly threadData = inject(ThreadDataService);

   public readonly threadId = input.required<string>();
   public readonly threadName = input('');

   private readonly placesResource = rxResource({
      params: () => this.threadId(),
      stream: ({ params }) => this.threadData.getThreadPlaces(params),
   });

   protected readonly comments = computed(() => (this.placesResource.hasValue() ? this.placesResource.value() : []));
   /** Unchanged places keep the same array, so a reload does not redraw the map. */
   protected readonly markers = computed(() => this.comments().flatMap(commentMarkers), {
      equal: (a, b) => JSON.stringify(a) === JSON.stringify(b),
   });

   /** The comment of the clicked place; null until a place is clicked. */
   protected readonly selectedId = signal<string | null>(null);
   protected readonly selected = computed(
      () => this.comments().find((c) => c.commentBody.disqusId === this.selectedId()) ?? null,
   );
   protected readonly elementId = 'thread-places-selected';

   constructor() {
      effect(() => {
         this.threadId();
         this.selectedId.set(null);
      });
   }

   /** Loads the places again: the AI pipeline adds them a while after the comments arrive. */
   public reload(): void {
      this.placesResource.reload();
   }

   protected select(commentId: string | null): void {
      if (commentId) this.selectedId.set(commentId);
   }

   /** "Komment megnyitása" in a popup: shows the comment and scrolls to it. */
   protected showComment(commentId: string): void {
      this.selectedId.set(commentId);
      // The card is drawn on the next change detection.
      setTimeout(() =>
         document.getElementById(this.elementId)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }),
      );
   }

   protected exportKml(): void {
      downloadKml(this.markers(), this.threadName() || 'Thread helyei', 'thread-helyek.kml');
   }
}
