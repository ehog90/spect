import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { CompactCommentComponent } from '@components/common/compact-comment/compact-comment.component';
import { PlacesMapComponent } from '@components/common/places-map/places-map.component';
import { commentMarkers, downloadKml } from '@helpers/comment-places.helper';
import { ThreadDataService } from '@services/data/thread-data.service';

/** Comments listed under the map before "még N". */
const COMMENTS_PREVIEW = 3;

/**
 * The places named in the thread's comments on one map, with those comments below it. Hidden while the thread has
 * none (its forum is not geolocatable, or nobody named a place).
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
               (commentOpened)="showComment($event)"
            />
            <ul class="tp-comments" role="list" aria-label="Kommentek helyekkel">
               @for (comment of visibleComments(); track comment.commentBody.disqusId) {
                  <li [id]="elementId(comment.commentBody.disqusId)">
                     <regor-compact-comment [comment]="comment" />
                  </li>
               }
            </ul>
            <div class="tp-footer">
               @if (hiddenComments() > 0) {
                  <button type="button" class="tp-more" (click)="showAll.set(true)">
                     még {{ hiddenComments() }} komment
                  </button>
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

      .tp-comments {
         display: flex;
         flex-direction: column;
         gap: 0.6rem;
         margin: 0.8rem 0 0;
         padding: 0;
         list-style: none;
      }

      .tp-footer {
         display: flex;
         flex-wrap: wrap;
         align-items: center;
         justify-content: space-between;
         gap: 0.5rem;
         margin-top: 0.6rem;
      }

      .tp-more {
         padding: 0;
         border: 0;
         background: none;
         color: var(--bs-primary);
         font-size: 0.8rem;
         font-weight: 700;
         cursor: pointer;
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

   protected readonly showAll = signal(false);
   protected readonly visibleComments = computed(() =>
      this.showAll() ? this.comments() : this.comments().slice(0, COMMENTS_PREVIEW),
   );
   protected readonly hiddenComments = computed(() => this.comments().length - this.visibleComments().length);

   constructor() {
      effect(() => {
         this.threadId();
         this.showAll.set(false);
      });
   }

   /** Loads the places again: the localizer adds them a while after the comments arrive. */
   public reload(): void {
      this.placesResource.reload();
   }

   protected elementId(commentId: string): string {
      return `thread-places-comment-${commentId}`;
   }

   protected showComment(commentId: string): void {
      this.showAll.set(true);
      // The folded-away cards are drawn on the next change detection.
      setTimeout(() =>
         document.getElementById(this.elementId(commentId))?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
      );
   }

   protected exportKml(): void {
      downloadKml(this.markers(), this.threadName() || 'Thread helyei', 'thread-helyek.kml');
   }
}
