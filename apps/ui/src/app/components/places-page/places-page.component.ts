import { Component, computed, inject, signal } from '@angular/core';
import { Store } from '@ngxs/store';
import { SetPlacesHours, SetPlacesMinZoom, TogglePlacesForum } from '@app/store/places/places.actions';
import { PlacesState } from '@app/store/places/places.state';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { MapMarker } from '@app/types/chat.type';
import type { WatchedForum } from '@app/types/forum.type';
import { CompactCommentComponent } from '@components/common/compact-comment/compact-comment.component';
import { PlacesMapComponent } from '@components/common/places-map/places-map.component';
import { ForumToggleComponent } from '@components/forum-toggle/forum-toggle.component';
import { RangeSelectorComponent } from '@components/range-selector/range-selector.component';
import { UiButtonComponent } from '@components/ui/button/ui-button.component';
import { UiSegmentedComponent, type UiSegmentedOption } from '@components/ui/segmented/ui-segmented.component';
import { commentMarkers, downloadKml, formatRadius, precisionRadius } from '@helpers/comment-places.helper';
import { formatHours, HOUR_STEPS, nearestHourIndex } from '@helpers/hour-steps.helper';
import { CommentDataService } from '@services/data/comment-data.service';
import { EssentialDataService } from '@services/data/essential-data.service';

/**
 * The precision filter's levels: a place is kept when its zoom is at least `minZoom` (0: every place). Above "Mind"
 * places without a zoom and approximate ones are left out: their precision is not known.
 */
const PRECISION_LEVELS: { minZoom: number; label: string }[] = [
   { minZoom: 0, label: 'Mind' },
   { minZoom: 8, label: 'Régió' },
   { minZoom: 10, label: 'Város' },
   { minZoom: 14, label: 'Kerület' },
   { minZoom: 17, label: 'Utca' },
];

const isPreciseEnough = (marker: MapMarker, minZoom: number): boolean =>
   minZoom === 0 || (!marker.approximate && marker.zoom != null && marker.zoom >= minZoom);

/**
 * Every place the AI pipeline found in the comments of a period, on one big map. The forums and the period are chosen
 * like on the statistics page; a comment is shown only when one of its places is clicked.
 */
@Component({
   selector: 'regor-places-page',
   template: `
      <h2 class="stat-title">Térkép</h2>

      <div class="stat-controls">
         <section class="stat-section">
            <h5 class="stat-section-title">Időszak</h5>
            <regor-range-selector
               [value]="hoursIndex()"
               (valueChange)="setHours(hourSteps[$event])"
               [min]="0"
               [max]="hourSteps.length - 1"
               [step]="1"
               [commitOnRelease]="true"
               [textTemplateStable]="hoursText"
               [textTemplateDirty]="hoursTextDirty"
            />
            <ng-template let-index #hoursText>
               <span class="stat-range-text">Elmúlt <b class="stat-range-value">{{ hoursLabel(index) }}</b></span>
            </ng-template>
            <ng-template let-index #hoursTextDirty>
               <span class="stat-range-text stat-range-dirty"
                  >Elmúlt <b class="stat-range-value">{{ hoursLabel(index) }}</b></span
               >
            </ng-template>
         </section>

         <section class="stat-section">
            <h5 class="stat-section-title">Fórumok</h5>
            @if (forums().length) {
               <div class="stat-forums pp-forums" role="group" aria-label="Fórumok megjelenítése">
                  @for (forum of forums(); track forum.disqusID) {
                     <regor-forum-toggle
                        [forum]="forum"
                        [active]="!hiddenForumIds().has(forum.disqusID)"
                        (toggled)="toggleForum(forum.disqusID)"
                     />
                  }
               </div>
            } @else if (!loading()) {
               <p class="pp-note">Ebben az időszakban egy fórumon sincs megtalált hely.</p>
            }
         </section>

         <section class="stat-section">
            <h5 class="stat-section-title">Pontosság</h5>
            <div class="pp-precision">
               <regor-ui-segmented
                  [options]="precisionOptions()"
                  [selected]="minZoom().toString()"
                  ariaLabel="Legalább ilyen pontos helyek"
                  (selectedChange)="setMinZoom(+$event)"
               />
            </div>
            <p class="pp-note">{{ precisionNote() }}</p>
         </section>
      </div>

      <section class="stat-section pp-map-section">
         <div class="pp-head">
            <h5 class="stat-section-title">Helyek az elmúlt {{ hoursLabel(hoursIndex()) }}</h5>
            <div class="pp-status">
               @if (loading()) {
                  <fa-icon [icon]="['fas', 'spinner']" animation="spin" class="stat-spinner" />
               } @else {
                  <span class="pp-count">{{ markers().length }} hely · {{ visibleComments().length }} komment</span>
               }
               @if (markers().length) {
                  <regor-ui-button [icon]="['fas', 'earth-europe']" (click)="exportKml()">KML</regor-ui-button>
               }
            </div>
         </div>

         <div class="pp-map-wrap">
            <regor-places-map
               [markers]="markers()"
               [comments]="visibleComments()"
               [popupComment]="false"
               label="A kommentek helyei"
               (markerSelected)="select($event)"
               (commentOpened)="selectedId.set($event)"
            />
            @if (!loading() && markers().length === 0) {
               <div class="pp-empty">
                  <fa-icon [icon]="['fas', 'map-location-dot']" />
                  <span>Nincs megjeleníthető hely.</span>
               </div>
            }
            @if (selected(); as comment) {
               <div class="pp-selected" aria-live="polite">
                  <div class="pp-selected-body">
                     <regor-compact-comment [comment]="comment" />
                  </div>
                  <button type="button" class="pp-close" (click)="selectedId.set(null)" aria-label="Komment bezárása">
                     <fa-icon [icon]="['fas', 'xmark']" />
                  </button>
               </div>
            }
         </div>
      </section>
   `,
   styleUrls: ['../forum-stat/forum-stat.component.scss', './places-page.component.scss'],
   imports: [
      CompactCommentComponent,
      FaIconComponent,
      ForumToggleComponent,
      PlacesMapComponent,
      RangeSelectorComponent,
      UiButtonComponent,
      UiSegmentedComponent,
   ],
})
export class PlacesPageComponent {
   private readonly store = inject(Store);
   private readonly commentData = inject(CommentDataService);
   private readonly watchedForums = toSignal(inject(EssentialDataService).getWatchedForums(), {
      initialValue: [] as WatchedForum[],
   });

   protected readonly hourSteps = HOUR_STEPS;
   protected readonly hours = this.store.selectSignal(PlacesState.getHours);
   protected readonly hoursIndex = computed(() => nearestHourIndex(this.hours()));
   private readonly hiddenIds = this.store.selectSignal(PlacesState.getHiddenForumIds);
   protected readonly hiddenForumIds = computed<ReadonlySet<string>>(() => new Set(this.hiddenIds()));
   protected readonly selectedId = signal<string | null>(null);

   private readonly placesResource = rxResource({
      params: () => this.hours(),
      stream: ({ params }) => this.commentData.getLocatedComments(params),
   });

   protected readonly loading = this.placesResource.isLoading;
   private readonly comments = computed(() => (this.placesResource.hasValue() ? this.placesResource.value() : []));

   /** The watched forums that have a comment with a place in the period, in the order of the watched forums. */
   protected readonly forums = computed(() => {
      const present = new Set(this.comments().map((c) => c.forumId));
      return this.watchedForums().filter((forum) => present.has(forum.disqusID));
   });

   protected readonly minZoom = this.store.selectSignal(PlacesState.getMinZoom);

   /** The places of the shown forums, before the precision filter. */
   private readonly forumMarkers = computed(() => {
      const hidden = this.hiddenForumIds();
      return this.comments()
         .filter((c) => !hidden.has(c.forumId))
         .flatMap(commentMarkers);
   });

   /** Unchanged places keep the same array, so a reload or an unrelated change does not redraw the map. */
   protected readonly markers = computed(
      () => this.forumMarkers().filter((m) => isPreciseEnough(m, this.minZoom())),
      { equal: (a, b) => a.length === b.length && JSON.stringify(a) === JSON.stringify(b) },
   );

   /** The comments of the shown forums with at least one place that passes the precision filter. */
   protected readonly visibleComments = computed(() => {
      const ids = new Set(this.markers().map((m) => m.commentId));
      return this.comments().filter((c) => ids.has(c.commentBody.disqusId));
   });

   /** The levels with how many places of the shown forums each keeps. */
   protected readonly precisionOptions = computed((): UiSegmentedOption[] => {
      const markers = this.forumMarkers();
      return PRECISION_LEVELS.map(({ minZoom, label }) => ({
         id: String(minZoom),
         label: `${label} ${markers.filter((m) => isPreciseEnough(m, minZoom)).length}`,
      }));
   });

   protected readonly precisionNote = computed(() => {
      const radius = precisionRadius(this.minZoom());
      return this.minZoom() === 0 || radius === null
         ? 'Minden hely, a hozzávetőlegesek is.'
         : `Legalább ${formatRadius(radius)} pontos helyek, hozzávetőlegesek nélkül.`;
   });

   protected readonly selected = computed(
      () => this.visibleComments().find((c) => c.commentBody.disqusId === this.selectedId()) ?? null,
   );

   protected hoursLabel(index: number): string {
      return formatHours(HOUR_STEPS[index]);
   }

   protected setHours(hours: number): void {
      this.store.dispatch(new SetPlacesHours(hours));
   }

   protected setMinZoom(minZoom: number): void {
      this.store.dispatch(new SetPlacesMinZoom(minZoom));
   }

   protected toggleForum(forumId: string): void {
      this.store.dispatch(new TogglePlacesForum(forumId));
   }

   protected select(marker: MapMarker): void {
      if (marker.commentId) this.selectedId.set(marker.commentId);
   }

   protected exportKml(): void {
      downloadKml(this.markers(), `Helyek az elmúlt ${formatHours(this.hours())}`, 'helyek.kml');
   }
}
