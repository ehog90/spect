import { Component, computed, inject, signal } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { MapMarker } from '@app/types/chat.type';
import type { WatchedForum } from '@app/types/forum.type';
import { CompactCommentComponent } from '@components/common/compact-comment/compact-comment.component';
import { PlacesMapComponent } from '@components/common/places-map/places-map.component';
import { ForumToggleComponent } from '@components/forum-toggle/forum-toggle.component';
import { RangeSelectorComponent } from '@components/range-selector/range-selector.component';
import { UiButtonComponent } from '@components/ui/button/ui-button.component';
import { commentMarkers, downloadKml } from '@helpers/comment-places.helper';
import { formatHours, HOUR_STEPS, nearestHourIndex } from '@helpers/hour-steps.helper';
import { CommentDataService } from '@services/data/comment-data.service';
import { EssentialDataService } from '@services/data/essential-data.service';

const DEFAULT_HOURS = 24;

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
               (valueChange)="hours.set(hourSteps[$event])"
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
               [commentLinks]="true"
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
                  <div class="pp-selected-bar">
                     <span class="pp-selected-thread" [title]="comment.threadBody.name">{{ comment.threadBody.name }}</span>
                     <button type="button" class="pp-close" (click)="selectedId.set(null)" aria-label="Komment bezárása">
                        <fa-icon [icon]="['fas', 'xmark']" />
                     </button>
                  </div>
                  <div class="pp-selected-body">
                     <regor-compact-comment [comment]="comment" />
                  </div>
               </div>
            }
         </div>
         @if (!selected() && markers().length) {
            <p class="pp-note">Kattints egy helyre a kommentje megnyitásához.</p>
         }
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
   ],
})
export class PlacesPageComponent {
   private readonly commentData = inject(CommentDataService);
   private readonly watchedForums = toSignal(inject(EssentialDataService).getWatchedForums(), {
      initialValue: [] as WatchedForum[],
   });

   protected readonly hourSteps = HOUR_STEPS;
   protected readonly hours = signal(DEFAULT_HOURS);
   protected readonly hoursIndex = computed(() => nearestHourIndex(this.hours()));
   protected readonly hiddenForumIds = signal<ReadonlySet<string>>(new Set());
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

   protected readonly visibleComments = computed(() => {
      const hidden = this.hiddenForumIds();
      return this.comments().filter((c) => !hidden.has(c.forumId));
   });

   /** Unchanged places keep the same array, so a reload or an unrelated change does not redraw the map. */
   protected readonly markers = computed(() => this.visibleComments().flatMap(commentMarkers), {
      equal: (a, b) => a.length === b.length && JSON.stringify(a) === JSON.stringify(b),
   });

   protected readonly selected = computed(
      () => this.visibleComments().find((c) => c.commentBody.disqusId === this.selectedId()) ?? null,
   );

   protected hoursLabel(index: number): string {
      return formatHours(HOUR_STEPS[index]);
   }

   protected toggleForum(forumId: string): void {
      this.hiddenForumIds.update((hidden) => {
         const next = new Set(hidden);
         if (!next.delete(forumId)) next.add(forumId);
         return next;
      });
   }

   protected select(marker: MapMarker): void {
      if (marker.commentId) this.selectedId.set(marker.commentId);
   }

   protected exportKml(): void {
      downloadKml(this.markers(), `Helyek az elmúlt ${formatHours(this.hours())}`, 'helyek.kml');
   }
}
