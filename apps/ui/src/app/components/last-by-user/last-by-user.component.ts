import { Component, computed, inject, input, signal } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { Comment } from '@app/types/comment.type';
import { SetMaxComments } from '@app/store/comment/comment.actions';
import { CommentState } from '@app/store/comment/comment.state';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { Store } from '@ngxs/store';
import { CommentDataService } from '@services/data/comment-data.service';
import { Subscription } from 'rxjs';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { UserHeaderComponent } from '../cadre-sheets/user-header/user-header.component';
import { RangeSelectorComponent } from '../range-selector/range-selector.component';
import { CommentComponent } from '../comment/comment.component';
import { UiSegmentedComponent, UiSegmentedOption } from '../ui/segmented/ui-segmented.component';

@UntilDestroy()
@Component({
   selector: 'regor-last-by-user',
   template: `
      <regor-user-header [userId]="userId()" />
      <section class="lbu-section">
         <h3 class="lbu-section-title">
            <fa-icon [icon]="['fas', 'history']" />
            Legutóbbi kommentek
         </h3>
         <div class="lbu-filter">
            <div class="lbu-count" [class.lbu-count--pending]="pendingCount() !== null" aria-live="polite">
               <span class="lbu-count-value">{{ pendingCount() ?? maxComments() }}</span>
               <span class="lbu-count-label">legutóbbi komment</span>
            </div>
            <regor-ui-segmented
               class="lbu-presets"
               ariaLabel="Kommentek száma"
               [options]="presetOptions"
               [selected]="selectedPreset()"
               (selectedChange)="setMaxComments(+$event)"
            />
         </div>
         <div class="lbu-slider">
            <regor-range-selector
               ariaLabel="Megjelenített kommentek száma"
               [value]="maxComments()"
               (valueChange)="setMaxComments($event)"
               [min]="minComments"
               [max]="maxCommentsLimit"
               [step]="20"
               (rangeChangedDirty)="pendingCount.set($event)"
               (rangeChanged)="pendingCount.set(null); loadComments()"
            />
            <div class="lbu-slider-scale" aria-hidden="true">
               <span>{{ minComments }}</span>
               <span>{{ maxCommentsLimit }}</span>
            </div>
         </div>
      </section>
      <div class="lbu-list">
         @for (comment of comments(); track comment) {
            <regor-comment [comment]="comment" [showBtnHistory]="false" />
         }
         @if (streamMonitor().isActive) {
            <div class="lbu-skeletons" aria-hidden="true">
               @for (n of comments().length ? [0] : skeletonRows; track n) {
                  <div class="lbu-skeleton">
                     <div class="lbu-sk-avatar"></div>
                     <div class="lbu-sk-lines">
                        <div class="lbu-sk-line" style="width: 34%"></div>
                        <div class="lbu-sk-line lbu-sk-line-sm" style="width: 92%"></div>
                        <div class="lbu-sk-line lbu-sk-line-sm" style="width: 68%"></div>
                     </div>
                  </div>
               }
            </div>
         } @else if (streamMonitor().error) {
            <div class="lbu-empty">
               <fa-icon class="lbu-empty-icon" [icon]="['fas', 'triangle-exclamation']" />
               <p class="lbu-empty-title">Nem sikerült betölteni a kommenteket</p>
               <button type="button" class="lbu-empty-action" (click)="loadComments()">Újrapróbálás</button>
            </div>
         } @else if (!comments().length) {
            <div class="lbu-empty">
               <fa-icon class="lbu-empty-icon" [icon]="['fas', 'comments']" />
               <p class="lbu-empty-title">A felhasználónak nincsenek kommentjei</p>
            </div>
         }
      </div>
   `,
   styleUrls: ['./last-by-user.component.scss'],
   imports: [
      UserHeaderComponent,
      RangeSelectorComponent,
      CommentComponent,
      FaIconComponent,
      UiSegmentedComponent,
   ],
})
export class LastByUserComponent {
   private readonly commentDataService = inject(CommentDataService);
   private readonly store = inject(Store);

   // #region Properties (3)

   public comments = signal<Comment[]>([]);
   public readonly skeletonRows = [0, 1, 2];
   public streamMonitor = createMonitorSignal();
   public readonly userId = input<string>(undefined);

   public readonly minComments = 100;
   public readonly maxCommentsLimit = 1000;
   public readonly presetOptions: UiSegmentedOption[] = [100, 300, 500, 1000].map((n) => ({
      id: String(n),
      label: String(n),
   }));
   /** The slider value while it is being dragged, before it is committed. */
   public readonly pendingCount = signal<number | null>(null);

   public maxComments = this.store.selectSignal(CommentState.getMaxComments);
   public readonly selectedPreset = computed(() => String(this.pendingCount() ?? this.maxComments()));

   private querySubscription: Subscription;

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   // The range selector emits `rangeChanged` on init, which performs the initial load.
   public loadComments() {
      this.comments.set([]);
      this.querySubscription?.unsubscribe();
      this.querySubscription = this.commentDataService
         .getLastCommentsByUserEventStream(this.userId(), this.maxComments())
         .pipe(monitorSignal(this.streamMonitor), untilDestroyed(this))
         .subscribe((c) => this.comments.update((comments) => [...comments, c]));
   }

   public setMaxComments(value: number) {
      this.store.dispatch(new SetMaxComments(value));
   }

   // #endregion Public Methods (1)
}
