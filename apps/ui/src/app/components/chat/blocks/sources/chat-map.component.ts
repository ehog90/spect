import {
   ChangeDetectionStrategy,
   Component,
   DestroyRef,
   ElementRef,
   ViewEncapsulation,
   effect,
   inject,
   viewChild,
} from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type * as Leaflet from 'leaflet';
import type { MapBlock, MapMarker } from '@app/types/chat.type';
import { ChatBlockBase } from '../../shared/chat-block/chat-block-base';
import { ChatBlockComponent } from '../../shared/chat-block/chat-block.component';
import { ChatBlockFullDirective } from '../../shared/chat-block/chat-block-views.directive';

const DEFAULT_ZOOM = 12;
const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>';

const escapeHtml = (value: string): string =>
   value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * The `maps` block of a chat answer: a Leaflet map with OpenStreetMap tiles and one marker per place. One marker is
 * centred at its `zoom` (12 when null), several are fitted. A marker's popup shows its label and address, and links
 * to the comment card when the place was mentioned in a comment. Drawn only once the block is active.
 */
@Component({
   selector: 'regor-chat-map',
   template: `
      @let b = block();
      <regor-chat-block
         [ctx]="ctx()"
         kind="Háromszögelés"
         icon="location-crosshairs"
         [subtitle]="b.markers.length === 1 ? b.markers[0].label : b.markers.length + ' hely'"
         [refreshable]="false"
      >
         <ng-template chatBlockFull>
            <div #map class="cm-map" role="application" aria-label="Háromszögelés"></div>
            <button type="button" class="cm-export" (click)="exportKml()" title="Letöltés KML-ként, Google Earth-be importálható">
               <fa-icon [icon]="['fas', 'earth-europe']" />Google Earth (KML)
            </button>
         </ng-template>
      </regor-chat-block>
   `,
   styles: `
      regor-chat-map {
         display: block;
         min-width: 0;

         .cm-map {
            height: clamp(16rem, 45vh, 26rem);
            border-radius: 0.8rem;
            overflow: hidden;
            // Keeps Leaflet's internal z-indexes from escaping over the page (menus, dialogs).
            isolation: isolate;
            background: rgba(var(--bs-primary-rgb), 0.06);
         }

         .leaflet-container {
            font: inherit;
         }

         .cm-pin {
            background: none;
            border: 0;
         }

         .cm-pin-dot {
            display: block;
            width: 100%;
            height: 100%;
            box-sizing: border-box;
            border-radius: 50%;
            border: 3px solid #fff;
            overflow: hidden;
            background: #f5a623;
            box-shadow:
               0 0 0 4px rgba(245, 166, 35, 0.35),
               0 0.4rem 0.9rem rgba(0, 0, 0, 0.45);
         }

         // An approximate place is a dashed, see-through ring: the spot is only about right.
         .cm-pin-approx .cm-pin-dot {
            border-style: dashed;
            background: rgba(245, 166, 35, 0.55);
            box-shadow: 0 0 0 6px rgba(245, 166, 35, 0.2);
         }

         .cm-approx {
            display: flex;
            align-items: center;
            gap: 0.35rem;
            font-size: 0.74rem;
            font-weight: 600;
            opacity: 0.75;
         }

         .cm-pin-dot img {
            display: block;
            width: 100%;
            height: 100%;
            object-fit: cover;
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

         // The app's dark theme darkens the OSM tiles instead of loading another tile set.
         html.dark & .leaflet-tile-pane {
            filter: invert(1) hue-rotate(180deg) brightness(0.92) contrast(0.88) saturate(0.7);
         }

         .leaflet-popup-content-wrapper {
            padding: 0;
            border-radius: 0.9rem;
            border: 1px solid rgba(var(--bs-primary-rgb), 0.35);
            background: var(--bs-dark);
            color: #222;
            box-shadow: 0 0.8rem 1.8rem -0.6rem rgba(0, 0, 0, 0.55);
         }

         .leaflet-popup-tip {
            background: var(--bs-dark);
            border: 1px solid rgba(var(--bs-primary-rgb), 0.35);
            box-shadow: none;
         }

         .leaflet-popup-content {
            margin: 0;
         }

         a.leaflet-popup-close-button {
            top: 0.45rem;
            right: 0.45rem;
            width: 1.4rem;
            height: 1.4rem;
            font: 700 1.1rem/1.4rem inherit;
            color: inherit;
            opacity: 0.55;

            &:hover {
               opacity: 1;
               color: var(--bs-primary);
            }
         }

         .cm-card {
            display: flex;
            flex-direction: column;
            gap: 0.2rem;
            min-width: 11rem;
            max-width: 17rem;
            padding: 0.7rem 2rem 0.75rem 0.9rem;
         }

         .cm-title {
            font-size: 0.92rem;
            font-weight: 700;
            line-height: 1.25;
            color: var(--bs-primary);
         }

         .cm-address {
            font-size: 0.78rem;
            line-height: 1.35;
            opacity: 0.75;
         }

         .cm-author {
            display: flex;
            align-items: center;
            gap: 0.4rem;
            margin-top: 0.15rem;
            font-size: 0.78rem;
            font-weight: 600;

            img {
               width: 1.3rem;
               height: 1.3rem;
               border-radius: 50%;
               object-fit: cover;
            }
         }

         .cm-comment {
            align-self: flex-start;
            margin-top: 0.4rem;
            padding: 0.25rem 0.7rem;
            border-radius: 0.6rem;
            border: 1px solid rgba(var(--bs-primary-rgb), 0.45);
            background: rgba(var(--bs-primary-rgb), 0.1);
            color: var(--bs-primary);
            font: inherit;
            font-size: 0.78rem;
            font-weight: 700;
            cursor: pointer;

            &:hover {
               background: rgba(var(--bs-primary-rgb), 0.2);
            }
         }

         .leaflet-bar {
            border: 1px solid rgba(var(--bs-primary-rgb), 0.35);
            border-radius: 0.7rem;
            overflow: hidden;
            box-shadow: none;

            a {
               background-color: var(--bs-dark);
               color: #222;
               border-bottom-color: rgba(var(--bs-primary-rgb), 0.25);

               &:hover {
                  color: var(--bs-primary);
               }
            }
         }

         .leaflet-control-attribution {
            padding: 0.1rem 0.5rem;
            border-radius: 0.6rem 0 0 0;
            background: rgba(250, 250, 250, 0.8);
            color: #444;
            font-size: 0.65rem;
         }

         html.dark & .leaflet-popup-content-wrapper {
            color: #f0f0f0;
         }

         html.dark & .leaflet-bar a {
            background-color: #222;
            color: #ddd;

            &:hover {
               color: var(--bs-primary);
            }
         }

         html.dark & .leaflet-control-attribution {
            background: rgba(34, 34, 34, 0.8);
            color: #aaa;
         }

         .leaflet-control-attribution a {
            color: var(--bs-primary);
         }
      }
   `,
   encapsulation: ViewEncapsulation.None,
   imports: [FaIconComponent, ChatBlockComponent, ChatBlockFullDirective],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatMapComponent extends ChatBlockBase<MapBlock> {
   private readonly mapElement = viewChild<ElementRef<HTMLElement>>('map');
   private map?: Leaflet.Map;
   private rendering = 0;
   private destroyed = false;

   constructor() {
      super();
      inject(DestroyRef).onDestroy(() => {
         this.destroyed = true;
         this.map?.remove();
      });
      effect(() => {
         const element = this.mapElement()?.nativeElement;
         const markers = this.block().markers;
         if (!this.enabled()) return;
         // The element is gone and comes back when the block is folded and opened, or refreshed.
         this.map?.remove();
         this.map = undefined;
         if (element) void this.draw(element, markers);
      });
   }

   private async draw(element: HTMLElement, markers: MapMarker[]): Promise<void> {
      const run = ++this.rendering;
      try {
         const module = await import('leaflet');
         // Leaflet 1.x is UMD, so depending on the interop the API is either on the namespace or on its default.
         const L: typeof Leaflet = (module as { default?: typeof Leaflet }).default ?? module;
         if (this.destroyed || run !== this.rendering || !element.isConnected || markers.length === 0) return;
         const map = L.map(element, { worldCopyJump: true });
         // The OpenStreetMap credit is required, the "Leaflet" prefix is not.
         map.attributionControl.setPrefix(false);
         L.tileLayer(TILE_URL, { maxZoom: 19, attribution: TILE_ATTRIBUTION }).addTo(map);
         const points = markers.map((m) => L.latLng(m.lat, m.lon));
         // The default marker image is resolved by path and is missing in a bundled app, so the pin is drawn in CSS.
         markers.forEach((m, i) =>
            L.marker(points[i], { icon: this.icon(L, m) })
               .addTo(map)
               .bindPopup(this.popup(m)),
         );
         if (markers.length === 1) map.setView(points[0], markers[0].zoom ?? DEFAULT_ZOOM);
         else map.fitBounds(L.latLngBounds(points), { padding: [30, 30], maxZoom: markers.find((m) => m.zoom)?.zoom ?? 16 });
         map.on('popupopen', (event) => {
            const button = event.popup.getElement()?.querySelector<HTMLElement>('[data-comment-id]');
            if (button) button.onclick = () => this.showComment(button.dataset['commentId']!);
         });
         this.map = map;
      } catch (err) {
         console.error('Cannot load the map', err);
      }
   }

   /** Downloads the places as a KML file, which Google Earth imports (File → Import KML file). */
   protected exportKml(): void {
      const xml = (value: string): string => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
      const places = this.block()
         .markers.map(
            (m) =>
               `<Placemark><name>${xml(m.label)}</name>${m.address ? `<description>${xml(m.address)}</description>` : ''}` +
               // KML orders the coordinates longitude first.
               `<Point><coordinates>${m.lon},${m.lat},0</coordinates></Point></Placemark>`,
         )
         .join('');
      const kml =
         `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>` +
         `<name>${xml(this.block().markers[0]?.label ?? 'Háromszögelés')}</name>${places}</Document></kml>`;
      const url = URL.createObjectURL(new Blob([kml], { type: 'application/vnd.google-earth.kml+xml' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'haromszogeles.kml';
      link.click();
      URL.revokeObjectURL(url);
   }

   /** A marker of a comment's place wears its author's profile picture; the orange dot stays behind it. */
   private icon(L: typeof Leaflet, marker: MapMarker): Leaflet.DivIcon {
      const url = this.picture(this.author(marker)?.avatar);
      const picture = url ? `<img src="${url}" alt="" onerror="this.remove()">` : '';
      return L.divIcon({
         className: marker.approximate ? 'cm-pin cm-pin-approx' : 'cm-pin',
         html: `<span class="cm-pin-dot">${picture}</span>`,
         iconSize: [30, 30],
         iconAnchor: [15, 15],
         popupAnchor: [0, -14],
      });
   }

   private popup(marker: MapMarker): string {
      const author = this.author(marker);
      const picture = this.picture(author?.avatar);
      const who = author
         ? `<div class="cm-author">${picture ? `<img src="${picture}" alt="" onerror="this.remove()">` : ''}<span>${escapeHtml(author.name)}</span></div>`
         : '';
      const address = marker.address ? `<div class="cm-address">${escapeHtml(marker.address)}</div>` : '';
      const link = marker.commentId
         ? `<button type="button" class="cm-comment" data-comment-id="${escapeHtml(marker.commentId)}">Komment megnyitása</button>`
         : '';
      const approx = marker.approximate ? '<div class="cm-approx">Hozzávetőleges hely</div>' : '';
      return `<div class="cm-card"><div class="cm-title">${escapeHtml(marker.label)}</div>${address}${approx}${who}${link}</div>`;
   }

   /**
    * Who wrote the comment a marker points at: the marker's `userId` looked up in the answer's users or, when that
    * finds no one, the author of the comment itself, so the picture does not depend on the user list being complete.
    */
   private author(marker: MapMarker): { name: string; avatar: string | null } | null {
      const user = marker.userId ? this.ctx().users().find((u) => u.userId === marker.userId) : undefined;
      if (user) {
         const name = user.customName || user.lastKnownNames?.displayName || user.userId;
         return { name, avatar: user.status !== 'DELETED' ? (user.lastKnownNames?.userName ?? null) : null };
      }
      const comment = marker.commentId
         ? this.ctx()
              .comments()
              .find((c) => c.commentBody.disqusId === marker.commentId)
         : undefined;
      const author = comment?.commentBody.author;
      return author ? { name: author.displayName || author.userName, avatar: author.userName || null } : null;
   }

   private picture(avatar: string | null | undefined): string | null {
      return avatar ? `/avatars/${encodeURIComponent(avatar)}.jpg` : null;
   }

   /** Scrolls to the comment's card in the answer's source list, when it is there. */
   private showComment(commentId: string): void {
      const card = document.getElementById(`chat-comment-${commentId}`);
      card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
   }
}
