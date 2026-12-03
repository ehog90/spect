import {
   ChangeDetectionStrategy,
   Component,
   DestroyRef,
   ElementRef,
   ViewEncapsulation,
   computed,
   effect,
   inject,
   signal,
   viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { of } from 'rxjs';
import { CommentDataService } from '@services/data/comment-data.service';
import { CompactCommentComponent } from '../../../common/compact-comment/compact-comment.component';
import type { Subscription } from 'rxjs';
import { UserStatusService } from '@services/user-status.service';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type * as Leaflet from 'leaflet';
import type { Comment } from '@app/types/comment.type';
import type { MapBlock, MapMarker } from '@app/types/chat.type';
import { ChatBlockBase } from '../../shared/chat-block/chat-block-base';
import { ChatBlockComponent } from '../../shared/chat-block/chat-block.component';
import { ChatBlockCompactDirective, ChatBlockFullDirective } from '../../shared/chat-block/chat-block-views.directive';

const DEFAULT_ZOOM = 12;
/** Comments listed under the map before "még N". */
const COMMENTS_PREVIEW = 3;
/** Characters of the comment shown in a marker's popup. */
const EXCERPT_LENGTH = 250;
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
         icon="draw-polygon"
         [subtitle]="b.markers.length === 1 ? b.markers[0].label : b.markers.length + ' hely'"
         [refreshable]="false"
      >
         <ng-template chatBlockFull>
            <div #map class="cm-map" role="application" aria-label="Háromszögelés"></div>
            @if (visibleComments().length > 0) {
               <ul class="cm-comments" role="list" aria-label="Kommentek">
                  @for (comment of visibleComments(); track comment.commentBody.disqusId) {
                     <li [id]="commentElementId(comment.commentBody.disqusId)">
                        <regor-compact-comment [comment]="comment" />
                     </li>
                  }
               </ul>
               @if (hiddenComments() > 0) {
                  <button type="button" class="cm-more" (click)="showAllComments.set(true)">
                     még {{ hiddenComments() }} komment
                  </button>
               }
            }
            <button type="button" class="cm-export" (click)="exportKml()" title="Letöltés KML-ként, Google Earth-be importálható">
               <fa-icon [icon]="['fas', 'earth-europe']" />Google Earth (KML)
            </button>
         </ng-template>
         <ng-template chatBlockCompact>
            <div class="cm-split">
               <div #map class="cm-map" role="application" aria-label="Háromszögelés"></div>
               @if (comments().length > 0) {
                  <div class="cm-side">
                     <ul class="cm-mini" role="list" aria-label="Kommentek">
                        @for (comment of miniComments(); track comment.commentBody.disqusId) {
                           <li class="cm-mini-row">
                              <span class="cm-mini-author">{{ comment.commentBody.author.displayName }}</span>
                              <span class="cm-mini-text">{{ snippet(comment) }}</span>
                           </li>
                        }
                     </ul>
                     @if (miniHidden() > 0) {
                        <button type="button" class="cm-more" (click)="showAllComments.set(true)">
                           még {{ miniHidden() }} komment
                        </button>
                     }
                  </div>
               }
            </div>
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

         .cm-quote {
            margin-top: 0.25rem;
            padding: 0.35rem 0.55rem;
            border-left: 3px solid rgba(var(--bs-primary-rgb), 0.6);
            border-radius: 0.3rem;
            background: rgba(var(--bs-primary-rgb), 0.08);
            font-size: 0.74rem;
            line-height: 1.4;
            overflow-wrap: anywhere;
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

         .cm-split {
            display: grid;
            gap: 0.7rem;
            grid-template-columns: minmax(0, 1fr);

            @media (min-width: 900px) {
               grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
               align-items: start;
            }
         }

         .cm-side {
            min-width: 0;
            max-height: clamp(16rem, 45vh, 26rem);
            overflow-y: auto;
         }

         .cm-mini {
            display: flex;
            flex-direction: column;
            gap: 0.2rem;
            margin: 0;
            padding: 0;
            list-style: none;
         }

         .cm-mini-row {
            display: flex;
            align-items: baseline;
            gap: 0.5rem;
            min-width: 0;
            padding: 0.3rem 0.5rem;
            border-radius: 0.6rem;
            background: rgba(var(--bs-primary-rgb), 0.06);
            font-size: 0.8rem;
         }

         .cm-mini-author {
            flex: 0 0 auto;
            max-width: 40%;
            overflow: hidden;
            font-weight: 750;
            text-overflow: ellipsis;
            white-space: nowrap;
         }

         .cm-mini-text {
            flex: 1 1 auto;
            min-width: 0;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            opacity: 0.8;
         }

         .cm-comments {
            display: flex;
            flex-direction: column;
            gap: 0.6rem;
            margin: 0.7rem 0 0;
            padding: 0;
            list-style: none;
         }

         .cm-more {
            margin-top: 0.5rem;
            padding: 0;
            border: 0;
            background: none;
            color: var(--bs-primary);
            font-size: 0.8rem;
            font-weight: 700;
            cursor: pointer;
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
   imports: [FaIconComponent, CompactCommentComponent, ChatBlockComponent, ChatBlockFullDirective, ChatBlockCompactDirective],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatMapComponent extends ChatBlockBase<MapBlock> {
   private readonly mapElement = viewChild<ElementRef<HTMLElement>>('map');
   private map?: Leaflet.Map;
   /** The drawn markers with their pins, to refresh a popup when its comment or author arrives. */
   private pinned: { marker: MapMarker; pin: Leaflet.Marker }[] = [];
   private readonly userStatus = inject(UserStatusService);
   private readonly commentData = inject(CommentDataService);

   // #region Comments

   /**
    * The comments the markers point at. The answer no longer carries them: the ids of the markers are loaded here in
    * one request. Older answers still have them in the answer's `comments`, which are used without a request.
    */
   private readonly commentIds = computed(() => {
      const listed = this.ctx().mapCommentIds();
      if (listed.length > 0) return listed;
      return [...new Set(this.block().markers.flatMap((m) => (m.commentId ? [m.commentId] : [])))];
   });

   private readonly loaded = rxResource({
      params: () => {
         if (!this.enabled()) return undefined;
         const have = new Set(this.ctx().comments().map((c) => c.commentBody.disqusId));
         const ids = this.commentIds().filter((id) => !have.has(id));
         return ids.length > 0 ? { ids, tick: this.ctx().refreshTick() } : undefined;
      },
      stream: ({ params }) => (params ? this.commentData.getCommentsByIds(params.ids) : of([])),
   });

   /** In the order of the ids (the markers'). */
   private readonly comments = computed(() => {
      const byId = new Map(
         [...this.ctx().comments(), ...(this.loaded.value() ?? [])].map((c) => [c.commentBody.disqusId, c] as const),
      );
      return this.commentIds().flatMap((id) => byId.get(id) ?? []);
   });

   protected readonly showAllComments = signal(false);
   protected readonly visibleComments = computed(() =>
      this.showAllComments() ? this.comments() : this.comments().slice(0, COMMENTS_PREVIEW),
   );
   protected readonly hiddenComments = computed(() => this.comments().length - this.visibleComments().length);

   protected readonly miniComments = computed(() =>
      this.showAllComments() ? this.comments() : this.comments().slice(0, COMMENTS_PREVIEW),
   );
   protected readonly miniHidden = computed(() => this.comments().length - this.miniComments().length);

   /** How a comment starts, as plain text on one line. */
   protected snippet(comment: Comment): string {
      return (comment.commentBody.message?.raw ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
   }

   protected commentElementId(commentId: string): string {
      return `${this.ctx().bodyId}-comment-${commentId}`;
   }

   // #endregion Comments

   /** Authors resolved by user id, as the comments resolve theirs (batched and cached). */
   private readonly resolved = new Map<string, { name: string; avatar: string | null }>();
   private lookups: Subscription[] = [];
   private rendering = 0;
   private destroyed = false;

   constructor() {
      super();
      inject(DestroyRef).onDestroy(() => {
         this.destroyed = true;
         this.map?.remove();
         this.stopLookups();
      });
      // The comments load after the map is drawn: their texts go into the popups when they arrive.
      effect(() => {
         this.comments();
         for (const { marker, pin } of this.pinned) pin.setPopupContent(this.popup(marker));
      });
      effect(() => {
         const element = this.mapElement()?.nativeElement;
         const markers = this.block().markers;
         if (!this.enabled()) return;
         // The element is gone and comes back when the block is folded and opened, or refreshed.
         this.map?.remove();
         this.map = undefined;
         this.pinned = [];
         this.stopLookups();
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
         const pins = markers.map((m, i) =>
            L.marker(points[i], { icon: this.icon(L, m) })
               .addTo(map)
               .bindPopup(this.popup(m)),
         );
         this.pinned = markers.map((marker, i) => ({ marker, pin: pins[i] }));
         this.resolveAuthors(L, markers, pins, run);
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
                  if (m.userId !== userId) return;
                  pins[i].setIcon(this.icon(L, m));
                  pins[i].setPopupContent(this.popup(m));
               });
            }),
         );
      }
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
      const text = this.excerpt(marker);
      const quote = text ? `<div class="cm-quote">${escapeHtml(text)}</div>` : '';
      const approx = marker.approximate ? '<div class="cm-approx">Hozzávetőleges hely</div>' : '';
      return `<div class="cm-card"><div class="cm-title">${escapeHtml(marker.label)}</div>${address}${approx}${who}${quote}${link}</div>`;
   }

   /**
    * Who wrote the comment a marker points at: the marker's `userId` as resolved by `resolveAuthors`, else looked up
    * in the answer's users, else the author of the comment itself (shown until the lookup answers).
    */
   /** The start of the marker's comment, as plain text: tags, quoted lines and extra whitespace removed. */
   private excerpt(marker: MapMarker): string {
      const comment = marker.commentId
         ? this.comments().find((c) => c.commentBody.disqusId === marker.commentId)
         : undefined;
      const text = (comment?.commentBody.message.raw ?? '')
         .replace(/^\s*>.*$/gm, ' ')
         .replace(/<[^>]*>/g, ' ')
         .replace(/\s+/g, ' ')
         .trim();
      return text.length > EXCERPT_LENGTH ? `${text.slice(0, EXCERPT_LENGTH).trimEnd()}…` : text;
   }

   private author(marker: MapMarker): { name: string; avatar: string | null } | null {
      const known = marker.userId ? this.resolved.get(marker.userId) : undefined;
      if (known) return known;
      const user = marker.userId ? this.ctx().users().find((u) => u.userId === marker.userId) : undefined;
      if (user) {
         const name = user.customName || user.lastKnownNames?.displayName || user.userId;
         return { name, avatar: user.status !== 'DELETED' ? (user.lastKnownNames?.userName ?? null) : null };
      }
      const comment = marker.commentId
         ? this.comments().find((c) => c.commentBody.disqusId === marker.commentId)
         : undefined;
      const author = comment?.commentBody.author;
      return author ? { name: author.displayName || author.userName, avatar: author.userName || null } : null;
   }

   private picture(avatar: string | null | undefined): string | null {
      return avatar ? `/avatars/${encodeURIComponent(avatar)}.jpg` : null;
   }

   /** Scrolls to the comment's card under the map. */
   private showComment(commentId: string): void {
      this.showAllComments.set(true);
      // The folded-away cards are drawn on the next change detection.
      setTimeout(() =>
         document
            .getElementById(this.commentElementId(commentId))
            ?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
      );
   }
}
