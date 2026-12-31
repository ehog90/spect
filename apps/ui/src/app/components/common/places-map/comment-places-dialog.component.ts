import { ChangeDetectionStrategy, Component, computed, input, viewChild } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { MapMarker } from '@app/types/chat.type';
import type { Comment } from '@app/types/comment.type';
import { commentMarkers, downloadKml, splitAddress } from '@helpers/comment-places.helper';
import { PlacesMapComponent } from './places-map.component';

/** The places named in one comment: a map and the list of the places, opened from the comment's footer. */
@Component({
   selector: 'regor-comment-places-dialog',
   template: `
      <regor-places-map [markers]="markers()" [comments]="[comment()]" label="A komment helyei" />
      <ul class="cpd-places" role="list" aria-label="Helyek">
         @for (place of places(); track $index) {
            <li>
               <button
                  type="button"
                  class="cpd-place"
                  [class.cpd-place--approx]="place.marker.approximate"
                  (click)="map()?.focus(place.marker)"
               >
                  <fa-icon class="cpd-pin" [icon]="['fas', 'location-dot']" />
                  <span class="cpd-text">
                     <span class="cpd-label">
                        {{ place.marker.label }}
                        @if (place.marker.approximate) {
                           <span class="cpd-approx">hozzávetőleges</span>
                        }
                     </span>
                     @if (place.address; as address) {
                        <span class="cpd-address">
                           <span class="cpd-address-main">{{ address.main }}</span>
                           @if (address.rest) {
                              <span class="cpd-address-rest">{{ address.rest }}</span>
                           }
                        </span>
                     }
                  </span>
               </button>
            </li>
         }
      </ul>
      <button type="button" class="cpd-export" (click)="exportKml()" title="Letöltés KML-ként, Google Earth-be importálható">
         <fa-icon [icon]="['fas', 'earth-europe']" />Google Earth (KML)
      </button>
   `,
   styles: `
      // The modal does not set a text colour, and the inherited body colour (#212529) is dark in both themes: the
      // list is drawn in the theme's primary colour, like the modal's title.
      :host {
         display: block;
         color: var(--bs-primary);
         --places-map-height: clamp(16rem, 55vh, 32rem);

         @media (max-width: 575.98px) {
            --places-map-height: clamp(13rem, 42vh, 20rem);
         }
      }

      .cpd-places {
         display: grid;
         grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
         gap: 0.35rem;
         margin: 0.6rem 0 0;
         padding: 0;
         list-style: none;
      }

      .cpd-place {
         display: flex;
         align-items: flex-start;
         gap: 0.45rem;
         width: 100%;
         height: 100%;
         padding: 0.35rem 0.55rem;
         border: 1px solid color-mix(in srgb, var(--bs-primary) 22%, transparent);
         border-radius: 0.6rem;
         background: color-mix(in srgb, var(--bs-primary) 6%, transparent);
         color: inherit;
         font: inherit;
         text-align: left;
         cursor: pointer;
         transition: background-color 0.15s ease, border-color 0.15s ease;

         &:hover {
            border-color: color-mix(in srgb, var(--bs-primary) 45%, transparent);
            background: color-mix(in srgb, var(--bs-primary) 12%, transparent);
         }

         &:focus-visible {
            outline: 2px solid var(--bs-primary);
            outline-offset: 2px;
         }
      }

      .cpd-pin {
         flex: 0 0 auto;
         margin-top: 0.15rem;
         font-size: 0.9rem;
      }

      .cpd-place--approx .cpd-pin {
         opacity: 0.6;
      }

      .cpd-text {
         display: flex;
         flex-direction: column;
         gap: 0.1rem;
         min-width: 0;
      }

      .cpd-label {
         display: flex;
         flex-wrap: wrap;
         align-items: baseline;
         gap: 0.2rem 0.45rem;
         font-size: 0.9rem;
         font-weight: 700;
         line-height: 1.25;
         overflow-wrap: anywhere;
      }

      .cpd-approx {
         padding: 0.05rem 0.45rem;
         border-radius: 999px;
         background: color-mix(in srgb, currentColor 14%, transparent);
         font-size: 0.7rem;
         font-weight: 600;
      }

      .cpd-address {
         display: flex;
         flex-direction: column;
         gap: 0;
         font-size: 0.78rem;
         line-height: 1.35;
         overflow-wrap: anywhere;
      }

      .cpd-address-main {
         font-weight: 600;
         color: color-mix(in srgb, currentColor 85%, transparent);
      }

      .cpd-address-rest {
         color: color-mix(in srgb, currentColor 65%, transparent);
      }

      .cpd-export {
         display: inline-flex;
         align-items: center;
         gap: 0.45rem;
         margin-top: 0.6rem;
         padding: 0.3rem 0.7rem;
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
   protected readonly map = viewChild(PlacesMapComponent);
   protected readonly markers = computed(() => commentMarkers(this.comment()));
   protected readonly places = computed(() =>
      this.markers().map((marker: MapMarker) => ({ marker, address: splitAddress(marker.address) })),
   );

   protected exportKml(): void {
      downloadKml(this.markers(), this.comment().threadBody.name || 'Komment helyei', 'komment-helyek.kml');
   }
}
