import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { PlacesPanelComponent } from '@components/common/places-map/places-panel.component';
import { CommentDataService } from '@services/data/comment-data.service';

/** How many of the user's newest comments with a place are drawn. */
const LIMIT = 50;

/** The places named in the user's newest comments, on a map; a comment opens by clicking one of its places. */
@Component({
   selector: 'regor-cadre-recent-places',
   template: `
      @if (placesResource.isLoading() && !comments().length) {
         <div class="crp-placeholder shimmer" aria-hidden="true"></div>
      } @else if (comments().length) {
         <p class="crp-total">
            {{ placeCount() }} hely az utolsó {{ comments().length }} helyet említő kommentből
         </p>
         <regor-places-panel
            [comments]="comments()"
            [label]="'A felhasználó helyei'"
            [kmlName]="'Helyek: ' + (userName() || userId())"
            kmlFile="felhasznalo-helyek"
         />
      } @else {
         <p class="crp-empty">A kommentjeiben még nincs megtalált hely.</p>
      }
   `,
   styles: `
      // A modal does not set a text colour; on the cadre sheet the section already uses the primary colour.
      :host {
         display: block;
         min-width: 0;
         color: var(--bs-primary);
         --places-map-height: clamp(16rem, 42vh, 24rem);
      }

      .crp-placeholder {
         height: var(--places-map-height);
         border-radius: 0.8rem;
      }

      .crp-total,
      .crp-empty {
         margin: 0 0 0.5rem;
         font-size: 0.8rem;
         opacity: 0.75;
      }

      .crp-empty {
         margin: 0;
      }
   `,
   imports: [PlacesPanelComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CadreRecentPlacesComponent {
   private readonly commentData = inject(CommentDataService);

   public readonly userId = input.required<string>();
   /** Shown in the name of the KML file. */
   public readonly userName = input<string | null>(null);

   protected readonly placesResource = rxResource({
      params: () => this.userId(),
      stream: ({ params }) => this.commentData.getUserLocatedComments(params, LIMIT),
   });

   protected readonly comments = computed(() => (this.placesResource.hasValue() ? this.placesResource.value() : []));
   protected readonly placeCount = computed(
      () => this.comments().reduce((sum, c) => sum + (c.geo?.places.filter((p) => p.geocoded).length ?? 0), 0),
   );
}
