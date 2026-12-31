import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { Comment } from '@app/types/comment.type';
import { commentMarkers, downloadKml } from '@helpers/comment-places.helper';
import { PlacesMapComponent } from './places-map.component';

/** The places named in one comment: a map and the list of the places, opened from the comment's footer. */
@Component({
   selector: 'regor-comment-places-dialog',
   template: `
      <regor-places-map [markers]="markers()" [comments]="[comment()]" label="A komment helyei" />
      <ul class="cpd-places" role="list">
         @for (place of markers(); track $index) {
            <li>
               <fa-icon [icon]="['fas', 'location-dot']" />
               <span class="cpd-label">{{ place.label }}</span>
               @if (place.approximate) {
                  <span class="cpd-approx">hozzávetőleges</span>
               }
               @if (place.address) {
                  <span class="cpd-address">{{ place.address }}</span>
               }
            </li>
         }
      </ul>
      <button type="button" class="cpd-export" (click)="exportKml()" title="Letöltés KML-ként, Google Earth-be importálható">
         <fa-icon [icon]="['fas', 'earth-europe']" />Google Earth (KML)
      </button>
   `,
   styles: `
      :host {
         display: block;
         --places-map-height: clamp(16rem, 55vh, 32rem);
      }

      .cpd-places {
         display: flex;
         flex-direction: column;
         gap: 0.3rem;
         margin: 0.8rem 0 0;
         padding: 0;
         list-style: none;
         font-size: 0.85rem;

         li {
            display: flex;
            flex-wrap: wrap;
            align-items: baseline;
            gap: 0.25rem 0.5rem;
         }

         fa-icon {
            color: var(--bs-primary);
         }
      }

      .cpd-label {
         font-weight: 700;
      }

      .cpd-approx {
         font-size: 0.75rem;
         opacity: 0.7;
      }

      .cpd-address {
         flex-basis: 100%;
         padding-left: 1.25rem;
         font-size: 0.78rem;
         opacity: 0.7;
      }

      .cpd-export {
         display: inline-flex;
         align-items: center;
         gap: 0.45rem;
         margin-top: 0.8rem;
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
   imports: [FaIconComponent, PlacesMapComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommentPlacesDialogComponent {
   public readonly comment = input.required<Comment>();
   protected readonly markers = computed(() => commentMarkers(this.comment()));

   protected exportKml(): void {
      downloadKml(this.markers(), this.comment().threadBody.name || 'Komment helyei', 'komment-helyek.kml');
   }
}
