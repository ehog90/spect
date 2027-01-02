import {
   ChangeDetectionStrategy,
   Component,
   DestroyRef,
   ElementRef,
   ViewEncapsulation,
   effect,
   inject,
   input,
   output,
   viewChild,
} from '@angular/core';
import type { Subscription } from 'rxjs';
import type * as Leaflet from 'leaflet';
import { UserStatusService } from '@services/user-status.service';
import type { Comment } from '@app/types/comment.type';
import type { MapMarker } from '@app/types/chat.type';
import type { User } from '@app/types/user.type';
import { formatRadius, precisionRadius, splitAddress } from '@helpers/comment-places.helper';

const DEFAULT_ZOOM = 12;
/** Characters of the comment shown in a marker's popup. */
const EXCERPT_LENGTH = 250;
const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>';

/** The pin's orange, for the precision circles. */
const PIN_COLOR = '#f5a623';
/** Places at least this precise (street, building) pulse. */
const PULSE_ZOOM = 17;
/** Pins closer than this on the screen, px, overlap: a click on one of them fans them all out. */
const OVERLAP_PX = 24;
/** Room of one fanned out pin along the circle, px (the pins are 30px). */
const FAN_SPACING_PX = 38;
/** Up to this many pins fan out in a circle, more in a spiral. */
const FAN_CIRCLE_MAX = 8;
/** The popup of a pin sits above it: Leaflet's default offset (0, 7) plus the pin's old popup anchor (0, -14). */
const POPUP_OFFSET: [number, number] = [0, -7];

/** Where the fanned out pins go, relative to the centre of the group, px. */
const fanOffsets = (count: number): { x: number; y: number }[] => {
   if (count <= FAN_CIRCLE_MAX) {
      const radius = Math.max(FAN_SPACING_PX, (FAN_SPACING_PX * count) / (2 * Math.PI));
      return Array.from({ length: count }, (_, i) => {
         const angle = -Math.PI / 2 + (2 * Math.PI * i) / count;
         return { x: radius * Math.cos(angle), y: radius * Math.sin(angle) };
      });
   }
   // A spiral whose turns keep the spacing: the angle step shrinks as the radius grows.
   const offsets: { x: number; y: number }[] = [];
   let radius = FAN_SPACING_PX;
   let angle = 0;
   for (let i = 0; i < count; i++) {
      angle += FAN_SPACING_PX / radius;
      offsets.push({ x: radius * Math.cos(angle), y: radius * Math.sin(angle) });
      radius += (FAN_SPACING_PX * 0.9) / (2 * Math.PI) * (FAN_SPACING_PX / radius);
   }
   return offsets;
};

/**
 * How strongly a precision circle is drawn, 0 (country, zoom 3) to 1 (building, zoom 18): the less precise a place,
 * the fainter its circle. An approximate place is fainter still.
 */
const circleStrength = (zoom: number, approximate: boolean): number =>
   ((Math.min(Math.max(zoom, 3), 18) - 3) / 15) * (approximate ? 0.6 : 1);

const escapeHtml = (value: string): string => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

type MapAuthor = { name: string; avatar: string | null };

/** A drawn marker: its pin and where the pin belongs when it is not fanned out. */
type Pinned = { marker: MapMarker; pin: Leaflet.Marker; home: Leaflet.LatLng };

/**
 * A Leaflet map with OpenStreetMap tiles and one marker per place, shared by the chat's map block, the places of a
 * comment and the thread page. One marker is centred at its `zoom` (12 when null), several are fitted. A marker of a
 * comment wears its author's profile picture; its popup shows the label, the address, the author and the start of
 * the comment. With `commentLinks` the popup also has a button that emits `commentOpened`. A circle around each
 * marker shows how precise the place is (`precisionRadius` of its zoom), dashed for an approximate one. Pins on the
 * same spot fan out when one of them is clicked, each then with its own popup; a click on the map or a zoom folds them
 * back.
 *
 * The height comes from `--places-map-height`.
 */
@Component({
   selector: 'regor-places-map',
   template: `<div #map class="pm-map" role="application" [attr.aria-label]="label()"></div>`,
   styles: `
      regor-places-map {
         display: block;
         min-width: 0;

         .pm-map {
            height: var(--places-map-height, clamp(16rem, 45vh, 26rem));
            border-radius: 0.8rem;
            overflow: hidden;
            // Keeps Leaflet's internal z-indexes from escaping over the page (menus, dialogs).
            isolation: isolate;
            background: rgba(var(--bs-primary-rgb), 0.06);
         }

         .leaflet-container {
            font: inherit;
         }

         .pm-pin {
            background: none;
            border: 0;
         }

         .pm-pin-dot {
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

         // The most precise places: a copy of the circle grows from it and fades, again and again.
         .pm-pulse {
            transform-box: fill-box;
            transform-origin: center;
            animation: pm-pulse 2s ease-out infinite;
            pointer-events: none;

            @media (prefers-reduced-motion: reduce) {
               animation: none;
               opacity: 0;
            }
         }

         @keyframes pm-pulse {
            from {
               transform: scale(1);
               opacity: 1;
            }
            to {
               transform: scale(2.6);
               opacity: 0;
            }
         }

         // An approximate place is a dashed, see-through ring: the spot is only about right.
         .pm-pin-approx .pm-pin-dot {
            border-style: dashed;
            background: rgba(245, 166, 35, 0.55);
            box-shadow: 0 0 0 6px rgba(245, 166, 35, 0.2);
         }

         .pm-pin-dot img {
            display: block;
            width: 100%;
            height: 100%;
            object-fit: cover;
         }

         .pm-quote {
            margin-top: 0.25rem;
            padding: 0.35rem 0.55rem;
            border-left: 3px solid rgba(var(--bs-primary-rgb), 0.6);
            border-radius: 0.3rem;
            background: rgba(var(--bs-primary-rgb), 0.08);
            font-size: 0.74rem;
            line-height: 1.4;
            overflow-wrap: anywhere;
         }

         .pm-approx {
            display: flex;
            align-items: center;
            gap: 0.35rem;
            font-size: 0.74rem;
            font-weight: 600;
            opacity: 0.75;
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

         .pm-card {
            display: flex;
            flex-direction: column;
            gap: 0.3rem;
            min-width: 11rem;
            max-width: min(18rem, 72vw);
            padding: 0.75rem 2rem 0.8rem 0.9rem;
            line-height: 1.4;
         }

         .pm-title {
            font-size: 0.92rem;
            font-weight: 700;
            line-height: 1.25;
            color: var(--bs-primary);
         }

         .pm-address {
            display: flex;
            flex-direction: column;
            font-size: 0.8rem;
            line-height: 1.4;
            overflow-wrap: anywhere;
         }

         .pm-address-main {
            font-weight: 600;
         }

         .pm-address-rest {
            color: color-mix(in srgb, currentColor 75%, transparent);
         }

         .pm-author {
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

         .pm-comment {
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
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlacesMapComponent {
   public readonly markers = input.required<MapMarker[]>();
   /** The comments the markers point at: the start of the text and the author go into the popups. */
   public readonly comments = input<Comment[]>([]);
   /** Users already known by the caller, used for the authors until their lookup answers. */
   public readonly users = input<User[]>([]);
   /** The map is drawn only while true (a folded chat block loads nothing). */
   public readonly active = input(true);
   /** The popups get a "Komment megnyitása" button emitting `commentOpened`. */
   public readonly commentLinks = input(false);
   /**
    * The popups show the comment (its author and start) too. Off where the caller shows the clicked comment itself
    * (`markerSelected`): the popup then has only the place.
    */
   public readonly popupComment = input(true);
   public readonly label = input('Térkép');
   public readonly commentOpened = output<string>();
   /** A marker was clicked (its popup opens too). */
   public readonly markerSelected = output<MapMarker>();

   private readonly mapElement = viewChild.required<ElementRef<HTMLElement>>('map');
   private readonly userStatus = inject(UserStatusService);
   private map?: Leaflet.Map;
   /** The drawn markers with their pins. */
   private pinned: Pinned[] = [];
   /** The one popup of the map, and the marker it is open on (refreshed when its comment or author arrives). */
   private popupLayer?: Leaflet.Popup;
   private popupEntry: Pinned | null = null;
   /** The pins fanned out right now, with the lines to their spot. */
   private fan: { entries: Pinned[]; legs: Leaflet.Polyline[] } | null = null;
   private leaflet?: typeof Leaflet;
   /** Authors resolved by user id, as the comments resolve theirs (batched and cached). */
   private readonly resolved = new Map<string, MapAuthor>();
   private lookups: Subscription[] = [];
   private rendering = 0;
   private destroyed = false;

   constructor() {
      inject(DestroyRef).onDestroy(() => {
         this.destroyed = true;
         this.map?.remove();
         this.stopLookups();
      });
      // The comments may load after the map is drawn: their texts go into the popups when they arrive.
      effect(() => {
         this.comments();
         this.users();
         this.commentLinks();
         this.popupComment();
         this.refreshPopup();
      });
      effect(() => {
         const element = this.mapElement().nativeElement;
         const markers = this.markers();
         if (!this.active()) return;
         this.map?.remove();
         this.map = undefined;
         this.pinned = [];
         this.fan = null;
         this.popupEntry = null;
         this.stopLookups();
         void this.draw(element, markers);
      });
      // A map whose height follows the window (the map page) or a dialog must be told when its element is resized.
      effect((onCleanup) => {
         const observer = new ResizeObserver(() => this.map?.invalidateSize());
         observer.observe(this.mapElement().nativeElement);
         onCleanup(() => observer.disconnect());
      });
   }

   private async draw(element: HTMLElement, markers: MapMarker[]): Promise<void> {
      const run = ++this.rendering;
      try {
         const module = await import('leaflet');
         // Leaflet 1.x is UMD, so depending on the interop the API is either on the namespace or on its default.
         const L: typeof Leaflet = (module as { default?: typeof Leaflet }).default ?? module;
         if (this.destroyed || run !== this.rendering || !element.isConnected || markers.length === 0) return;
         this.leaflet = L;
         const map = L.map(element, { worldCopyJump: true });
         // The OpenStreetMap credit is required, the "Leaflet" prefix is not.
         map.attributionControl.setPrefix(false);
         L.tileLayer(TILE_URL, { maxZoom: 19, attribution: TILE_ATTRIBUTION }).addTo(map);
         const points = markers.map((m) => L.latLng(m.lat, m.lon));
         // Under the pins (overlay pane) and not clickable, so the pins stay easy to hit. The less precise a place, the
         // fainter its circle; the most precise ones get a second circle that pulses outwards from it.
         markers.forEach((m, i) => {
            const radius = precisionRadius(m.zoom);
            if (radius === null || m.zoom == null) return;
            const strength = circleStrength(m.zoom, !!m.approximate);
            const style = {
               radius,
               interactive: false,
               color: PIN_COLOR,
               fillColor: PIN_COLOR,
               dashArray: m.approximate ? '6 6' : undefined,
            };
            L.circle(points[i], {
               ...style,
               weight: 1 + strength,
               opacity: 0.15 + 0.7 * strength,
               fillOpacity: 0.02 + 0.13 * strength,
            }).addTo(map);
            if (m.zoom >= PULSE_ZOOM && !m.approximate) {
               L.circle(points[i], { ...style, weight: 2, opacity: 0.9, fillOpacity: 0.25, className: 'pm-pulse' }).addTo(map);
            }
         });
         // The default marker image is resolved by path and is missing in a bundled app, so the pin is drawn in CSS.
         // The popups are opened by hand (one for the map), so a click on overlapping pins can fan them out instead.
         const pins = markers.map((m, i) => L.marker(points[i], { icon: this.icon(L, m) }).addTo(map));
         this.pinned = markers.map((marker, i) => ({ marker, pin: pins[i], home: points[i] }));
         this.pinned.forEach((entry) => entry.pin.on('click', () => this.onPinClick(map, entry)));
         this.popupLayer = L.popup({ offset: POPUP_OFFSET });
         this.resolveAuthors(L, markers, pins, run);
         if (markers.length === 1) map.setView(points[0], markers[0].zoom ?? DEFAULT_ZOOM);
         else
            map.fitBounds(L.latLngBounds(points), {
               padding: [30, 30],
               maxZoom: markers.find((m) => m.zoom)?.zoom ?? 16,
            });
         map.on('popupopen', () => this.wirePopup());
         map.on('popupclose', () => (this.popupEntry = null));
         map.on('click zoomstart', () => this.fold());
         this.map = map;
         // A map drawn in an opening dialog measures its element before the dialog has its final size.
         setTimeout(() => {
            if (this.map === map) map.invalidateSize();
         }, 250);
      } catch (err) {
         console.error('Cannot load the map', err);
      }
   }

   /** Centres the map on a marker and opens its popup. */
   public focus(marker: MapMarker): void {
      const entry = this.pinned.find((p) => p.marker === marker);
      if (!this.map || !entry) return;
      this.fold();
      this.map.setView(entry.home, Math.max(this.map.getZoom(), marker.zoom ?? DEFAULT_ZOOM));
      this.openPopup(this.map, entry);
   }

   /** A pin alone, or one of a fan, opens; one with others on its spot fans them out first. */
   private onPinClick(map: Leaflet.Map, entry: Pinned): void {
      if (!this.fan?.entries.includes(entry)) {
         this.fold();
         const at = map.latLngToLayerPoint(entry.home);
         const group = this.pinned.filter((p) => map.latLngToLayerPoint(p.home).distanceTo(at) <= OVERLAP_PX);
         if (group.length > 1) {
            this.unfold(map, group);
            return;
         }
      }
      this.openPopup(map, entry);
      this.markerSelected.emit(entry.marker);
   }

   /** Moves the pins of a spot around it, each with a line to the spot, on top of the others. */
   private unfold(map: Leaflet.Map, group: Pinned[]): void {
      const L = this.leaflet!;
      map.closePopup();
      const points = group.map((p) => map.latLngToLayerPoint(p.home));
      const centre = L.point(
         points.reduce((sum, p) => sum + p.x, 0) / points.length,
         points.reduce((sum, p) => sum + p.y, 0) / points.length,
      );
      const spot = map.layerPointToLatLng(centre);
      const offsets = fanOffsets(group.length);
      const legs = group.map((entry, i) => {
         const at = map.layerPointToLatLng(centre.add(L.point(offsets[i].x, offsets[i].y)));
         entry.pin.setLatLng(at).setZIndexOffset(10_000);
         return L.polyline([spot, at], { color: PIN_COLOR, weight: 2, opacity: 0.85, interactive: false }).addTo(map);
      });
      this.fan = { entries: group, legs };
   }

   /** Puts the fanned out pins back on their spot. */
   private fold(): void {
      if (!this.fan) return;
      for (const entry of this.fan.entries) entry.pin.setLatLng(entry.home).setZIndexOffset(0);
      this.fan.legs.forEach((leg) => leg.remove());
      if (this.popupEntry && this.fan.entries.includes(this.popupEntry)) this.map?.closePopup();
      this.fan = null;
   }

   private openPopup(map: Leaflet.Map, entry: Pinned): void {
      if (!this.popupLayer) return;
      this.popupEntry = entry;
      this.popupLayer.setLatLng(entry.pin.getLatLng()).setContent(this.popup(entry.marker)).openOn(map);
   }

   /** Rewrites the open popup, for a comment or an author that arrived since it opened. */
   private refreshPopup(): void {
      if (!this.popupEntry || !this.popupLayer?.isOpen()) return;
      this.popupLayer.setContent(this.popup(this.popupEntry.marker));
      this.wirePopup();
   }

   /** The popup's HTML is rewritten on every change, so its button is wired again each time. */
   private wirePopup(): void {
      const button = this.popupLayer?.getElement()?.querySelector<HTMLElement>('[data-comment-id]');
      if (button) button.onclick = () => this.commentOpened.emit(button.dataset['commentId']!);
   }

   private stopLookups(): void {
      this.lookups.forEach((lookup) => lookup.unsubscribe());
      this.lookups = [];
   }

   /**
    * Looks the markers' `userId`s up the way the comments do (`UserStatusService`: one batched, cached request for
    * all of them), and puts the author's picture and name on the markers once they are known.
    */
   private resolveAuthors(L: typeof Leaflet, markers: MapMarker[], pins: Leaflet.Marker[], run: number): void {
      const ids = new Set(markers.flatMap((m) => (m.userId ? [m.userId] : [])));
      for (const userId of ids) {
         this.lookups.push(
            this.userStatus.watchUserStatus(userId).subscribe((status) => {
               const user = status.userData;
               if (!user || run !== this.rendering || this.destroyed) return;
               this.resolved.set(userId, {
                  name: user.customName || user.lastKnownNames?.displayName || userId,
                  avatar: user.status !== 'DELETED' ? (user.lastKnownNames?.userName ?? null) : null,
               });
               markers.forEach((m, i) => {
                  if (m.userId === userId) pins[i].setIcon(this.icon(L, m));
               });
               if (this.popupEntry?.marker.userId === userId) this.refreshPopup();
            }),
         );
      }
   }

   /** A marker of a comment's place wears its author's profile picture; the orange dot stays behind it. */
   private icon(L: typeof Leaflet, marker: MapMarker): Leaflet.DivIcon {
      const url = this.picture(this.author(marker)?.avatar);
      const picture = url ? `<img src="${url}" alt="" onerror="this.remove()">` : '';
      return L.divIcon({
         className: marker.approximate ? 'pm-pin pm-pin-approx' : 'pm-pin',
         html: `<span class="pm-pin-dot">${picture}</span>`,
         iconSize: [30, 30],
         iconAnchor: [15, 15],
         popupAnchor: [0, -14],
      });
   }

   private popup(marker: MapMarker): string {
      const withComment = this.popupComment();
      const author = withComment ? this.author(marker) : null;
      const picture = this.picture(author?.avatar);
      const who = author
         ? `<div class="pm-author">${picture ? `<img src="${picture}" alt="" onerror="this.remove()">` : ''}<span>${escapeHtml(author.name)}</span></div>`
         : '';
      const parts = splitAddress(marker.address);
      const address = parts
         ? `<div class="pm-address"><span class="pm-address-main">${escapeHtml(parts.main)}</span>` +
           (parts.rest ? `<span class="pm-address-rest">${escapeHtml(parts.rest)}</span>` : '') +
           '</div>'
         : '';
      const link =
         marker.commentId && this.commentLinks() && withComment
            ? `<button type="button" class="pm-comment" data-comment-id="${escapeHtml(marker.commentId)}">Komment megnyitása</button>`
            : '';
      const text = withComment ? this.excerpt(marker) : '';
      const quote = text ? `<div class="pm-quote">${escapeHtml(text)}</div>` : '';
      const radius = precisionRadius(marker.zoom);
      const precision = radius === null ? '' : `pontosság ${formatRadius(radius)}`;
      const note = marker.approximate
         ? ['Hozzávetőleges hely', precision].filter(Boolean).join(', ')
         : precision.replace(/^p/, 'P');
      const approx = note ? `<div class="pm-approx">${note}</div>` : '';
      return `<div class="pm-card"><div class="pm-title">${escapeHtml(marker.label)}</div>${address}${approx}${who}${quote}${link}</div>`;
   }

   private commentOf(marker: MapMarker): Comment | undefined {
      return marker.commentId ? this.comments().find((c) => c.commentBody.disqusId === marker.commentId) : undefined;
   }

   /** The start of the marker's comment, as plain text: tags, quoted lines and extra whitespace removed. */
   private excerpt(marker: MapMarker): string {
      const text = (this.commentOf(marker)?.commentBody.message.raw ?? '')
         .replace(/^\s*>.*$/gm, ' ')
         .replace(/<[^>]*>/g, ' ')
         .replace(/\s+/g, ' ')
         .trim();
      return text.length > EXCERPT_LENGTH ? `${text.slice(0, EXCERPT_LENGTH).trimEnd()}…` : text;
   }

   /**
    * Who wrote the comment a marker points at: the marker's `userId` as resolved by `resolveAuthors`, else looked up
    * in `users`, else the author of the comment itself (shown until the lookup answers).
    */
   private author(marker: MapMarker): MapAuthor | null {
      const known = marker.userId ? this.resolved.get(marker.userId) : undefined;
      if (known) return known;
      const user = marker.userId ? this.users().find((u) => u.userId === marker.userId) : undefined;
      if (user) {
         const name = user.customName || user.lastKnownNames?.displayName || user.userId;
         return { name, avatar: user.status !== 'DELETED' ? (user.lastKnownNames?.userName ?? null) : null };
      }
      const author = this.commentOf(marker)?.commentBody.author;
      return author ? { name: author.displayName || author.userName, avatar: author.userName || null } : null;
   }

   private picture(avatar: string | null | undefined): string | null {
      return avatar ? `/avatars/${encodeURIComponent(avatar)}.jpg` : null;
   }
}
