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
         kind="Térkép"
         icon="map-location-dot"
         [subtitle]="b.markers.length === 1 ? b.markers[0].label : b.markers.length + ' hely'"
         [refreshable]="false"
      >
         <ng-template chatBlockFull>
            <div #map class="cm-map" role="application" aria-label="Térkép"></div>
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
            background: #f5a623;
            box-shadow:
               0 0 0 4px rgba(245, 166, 35, 0.35),
               0 0.4rem 0.9rem rgba(0, 0, 0, 0.45);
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

         .cm-comment {
            display: inline-block;
            margin-top: 0.3rem;
            padding: 0;
            border: 0;
            background: none;
            color: var(--bs-primary);
            font-weight: 600;
            cursor: pointer;
            text-decoration: underline;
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
         L.tileLayer(TILE_URL, { maxZoom: 19, attribution: TILE_ATTRIBUTION }).addTo(map);
         const points = markers.map((m) => L.latLng(m.lat, m.lon));
         // The default marker image is resolved by path and is missing in a bundled app, so the pin is drawn in CSS.
         const icon = L.divIcon({
            className: 'cm-pin',
            html: '<span class="cm-pin-dot"></span>',
            iconSize: [30, 30],
            iconAnchor: [15, 15],
            popupAnchor: [0, -14],
         });
         markers.forEach((m, i) => L.marker(points[i], { icon }).addTo(map).bindPopup(this.popup(m)));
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
         `<name>${xml(this.block().markers[0]?.label ?? 'Térkép')}</name>${places}</Document></kml>`;
      const url = URL.createObjectURL(new Blob([kml], { type: 'application/vnd.google-earth.kml+xml' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'terkep.kml';
      link.click();
      URL.revokeObjectURL(url);
   }

   private popup(marker: MapMarker): string {
      const address = marker.address ? `<br>${escapeHtml(marker.address)}` : '';
      const link = marker.commentId
         ? `<br><button type="button" class="cm-comment" data-comment-id="${escapeHtml(marker.commentId)}">Komment</button>`
         : '';
      return `<strong>${escapeHtml(marker.label)}</strong>${address}${link}`;
   }

   /** Scrolls to the comment's card in the answer's source list, when it is there. */
   private showComment(commentId: string): void {
      const card = document.getElementById(`chat-comment-${commentId}`);
      card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
   }
}
