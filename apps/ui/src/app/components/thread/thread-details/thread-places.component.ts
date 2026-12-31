import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { PlacesPanelComponent } from '@components/common/places-map/places-panel.component';
import { commentMarkers } from '@helpers/comment-places.helper';
import { ThreadDataService } from '@services/data/thread-data.service';

/**
 * The places named in the thread's comments on one map (`regor-places-panel`). Hidden while the thread has none (its
 * forum has no geolocation, or nobody named a place).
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
            <regor-places-panel
               [comments]="comments()"
               label="A thread helyei"
               [kmlName]="threadName() || 'Thread helyei'"
               kmlFile="thread-helyek"
            />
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
   `,
   imports: [FaIconComponent, PlacesPanelComponent],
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
   protected readonly markers = computed(() => this.comments().flatMap(commentMarkers));

   /** Loads the places again: the AI pipeline adds them a while after the comments arrive. */
   public reload(): void {
      this.placesResource.reload();
   }
}
