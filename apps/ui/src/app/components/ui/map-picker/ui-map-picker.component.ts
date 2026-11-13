import {
   Component,
   DestroyRef,
   ElementRef,
   ViewEncapsulation,
   afterNextRender,
   effect,
   inject,
   input,
   output,
   signal,
   viewChild,
} from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type * as Leaflet from 'leaflet';
import { GeoLocation } from '@app/types/location.type';
import { UiAlertComponent } from '../alert/ui-alert.component';

const DEFAULT_ZOOM = 6;
const COORDINATE_DECIMALS = 4;
const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

const geolocationErrors: Record<number, string> = {
   1: 'A helymeghatározás engedélye le van tiltva a böngészőben.',
   2: 'Az aktuális helyzet most nem érhető el.',
   3: 'A helymeghatározás túllépte az időkorlátot.',
};

const round = (value: number): number => Number(value.toFixed(COORDINATE_DECIMALS));

@Component({
   selector: 'regor-ui-map-picker',
   template: `
      <div class="mp">
         <div #map class="mp-map" role="application" aria-label="Térkép a helyszín kiválasztásához"></div>
         <button
            type="button"
            class="mp-locate"
            title="Aktuális helyzetem"
            aria-label="Aktuális helyzetem"
            [disabled]="locating()"
            (click)="locate()"
         >
            <fa-icon [icon]="['fas', locating() ? 'spinner' : 'location-crosshairs']" [animation]="locating() ? 'spin' : undefined" />
         </button>
      </div>
      @if (error(); as message) {
         <regor-ui-alert class="mp-error" variant="warning">{{ message }}</regor-ui-alert>
      }
   `,
   styleUrl: './ui-map-picker.component.scss',
   // Leaflet builds its DOM outside of Angular, so the pin styles have to be global.
   encapsulation: ViewEncapsulation.None,
   imports: [FaIconComponent, UiAlertComponent],
})
export class UiMapPickerComponent {
   public readonly location = input.required<GeoLocation>();
   public readonly locationChange = output<GeoLocation>();

   protected readonly error = signal<string | null>(null);
   protected readonly locating = signal(false);

   private readonly mapElement = viewChild.required<ElementRef<HTMLElement>>('map');
   private leaflet?: typeof Leaflet;
   private map?: Leaflet.Map;
   private marker?: Leaflet.Marker;
   private destroyed = false;

   constructor() {
      inject(DestroyRef).onDestroy(() => {
         this.destroyed = true;
         this.map?.remove();
      });

      afterNextRender(() => void this.initMap());

      effect(() => {
         const { lat, lon } = this.location();
         this.showLocation(lat, lon);
      });
   }

   protected locate() {
      if (!('geolocation' in navigator)) {
         this.error.set('A böngésző nem támogatja a helymeghatározást.');
         return;
      }
      this.error.set(null);
      this.locating.set(true);
      navigator.geolocation.getCurrentPosition(
         ({ coords }) => {
            this.locating.set(false);
            this.pick(coords.latitude, coords.longitude);
         },
         (err) => {
            this.locating.set(false);
            this.error.set(geolocationErrors[err.code] ?? 'A helymeghatározás nem sikerült.');
         },
         { timeout: 15_000, maximumAge: 60_000 },
      );
   }

   private async initMap() {
      try {
         const module = await import('leaflet');
         // Leaflet 1.x is UMD, so depending on the interop the API is either on the namespace or on its default.
         const L: typeof Leaflet = (module as { default?: typeof Leaflet }).default ?? module;
         if (this.destroyed) {
            return;
         }
         this.leaflet = L;
         const { lat, lon } = this.location();
         const map = L.map(this.mapElement().nativeElement, {
            center: [lat, lon],
            zoom: DEFAULT_ZOOM,
            worldCopyJump: true,
         });
         L.tileLayer(TILE_URL, { maxZoom: 19, attribution: TILE_ATTRIBUTION }).addTo(map);
         this.marker = L.marker([lat, lon], {
            draggable: true,
            icon: L.divIcon({
               className: 'mp-pin',
               html: '<span class="mp-pin-dot"></span>',
               iconSize: [30, 30],
               iconAnchor: [15, 15],
            }),
         }).addTo(map);
         map.on('click', (event: Leaflet.LeafletMouseEvent) => this.pickFromLatLng(event.latlng));
         this.marker.on('dragend', () => this.pickFromLatLng(this.marker!.getLatLng()));
         this.map = map;
      } catch (err) {
         console.error('Cannot load the map', err);
         this.error.set('A térkép betöltése nem sikerült.');
      }
   }

   private pickFromLatLng(latlng: Leaflet.LatLng) {
      const wrapped = latlng.wrap();
      this.pick(wrapped.lat, wrapped.lng);
   }

   private pick(lat: number, lon: number) {
      this.error.set(null);
      this.locationChange.emit({ lat: round(lat), lon: round(lon) });
   }

   private showLocation(lat: number, lon: number) {
      if (!this.map || !this.marker || !this.leaflet) {
         return;
      }
      const latlng = this.leaflet.latLng(lat, lon);
      this.marker.setLatLng(latlng);
      if (!this.map.getBounds().contains(latlng)) {
         this.map.panTo(latlng);
      }
   }
}
