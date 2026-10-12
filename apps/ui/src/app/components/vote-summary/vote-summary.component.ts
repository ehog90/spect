import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { IUserNameWithId, IUserVoteSummary } from '@app/interfaces';
import { SetVoteDaysBack } from '@app/store/vote/vote.actions';
import { VoteState } from '@app/store/vote/vote.state';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { Store } from '@ngxs/store';
import { UserDataService } from '@services/data/user-data.service';
import { VoteService } from '@services/data/vote.service';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged, filter, map, switchMap, tap } from 'rxjs/operators';

import { ProfilePictureDirective } from '../../directives/profile-picture.directive';
import { RangeSelectorComponent } from '../range-selector/range-selector.component';
import { UiSegmentedComponent, UiSegmentedOption } from '../ui/segmented/ui-segmented.component';
import { UserBadgeComponent } from '../user-badge/user-badge.component';
import { VoteSummaryChartComponent } from './vote-summary-chart/vote-summary-chart.component';
import { VoteSummaryGraph3dComponent } from './vote-summary-graph-3d/vote-summary-graph-3d.component';

@Component({
   selector: 'regor-vote-summary',
   templateUrl: './vote-summary.component.html',
   styleUrl: './vote-summary.component.scss',
   changeDetection: ChangeDetectionStrategy.OnPush,
   imports: [
      FaIconComponent,
      FormsModule,
      RouterLink,
      ProfilePictureDirective,
      RangeSelectorComponent,
      UiSegmentedComponent,
      UserBadgeComponent,
      VoteSummaryChartComponent,
      VoteSummaryGraph3dComponent,
   ],
})
export class VoteSummaryComponent {
   private readonly userDataService = inject(UserDataService);
   private readonly voteService = inject(VoteService);
   private readonly store = inject(Store);
   private readonly destroyRef = inject(DestroyRef);
   private readonly searchRequests$ = new Subject<string>();

   public readonly searchString = signal('');
   public readonly results = signal<IUserNameWithId[] | null>(null);
   public readonly dropdownOpen = signal(false);
   public readonly selectedUser = signal<IUserNameWithId | null>(null);
   public readonly summary = signal<IUserVoteSummary | null>(null);
   public readonly nameLookup = signal<Record<string, { name: string; userName: string }>>({});

   /** Trailing window in days — persisted in NGXS so it survives reloads. */
   public readonly daysBack = this.store.selectSignal(VoteState.getDaysBack);

   public readonly centerLabel = computed(() => {
      const user = this.selectedUser();
      return user ? user.displayName || user.userName : '';
   });

   public readonly centerUserName = computed(() => this.selectedUser()?.userName ?? '');

   /** Which visualization is shown. */
   public readonly viewMode = signal<string>('sankey');
   public readonly viewOptions: UiSegmentedOption[] = [
      { id: 'sankey', label: 'Diagram', icon: ['fas', 'diagram-project'] },
      { id: 'graph3d', label: '3D', icon: ['fas', 'cube'] },
   ];

   public readonly searchMonitor = createMonitorSignal();
   public readonly summaryMonitor = createMonitorSignal();

   private summarySubscription?: Subscription;
   private closeTimer?: ReturnType<typeof setTimeout>;

   constructor() {
      this.searchRequests$
         .pipe(
            debounceTime(250),
            distinctUntilChanged(),
            tap(() => this.results.set(null)),
            switchMap((term) =>
               this.userDataService.searchUserCache(term, 10).pipe(monitorSignal(this.searchMonitor)),
            ),
            filter((users) => users != null),
            map((users) =>
               users.map(
                  (user) =>
                     ({
                        userId: user.userId,
                        userName: user.lastKnownNames.userName,
                        displayName: user.lastKnownNames.displayName,
                     }) as IUserNameWithId,
               ),
            ),
            takeUntilDestroyed(),
         )
         .subscribe((users) => this.results.set(users));
   }

   /** Fired as the user types — debounced search feeding the dropdown. */
   public onType(): void {
      const term = this.searchString().trim();
      this.dropdownOpen.set(true);
      if (!term) {
         this.results.set(null);
         this.searchMonitor.setInactive();
         return;
      }
      this.searchRequests$.next(term);
   }

   public openDropdown(): void {
      if (this.searchString().trim() && this.results() !== null) {
         this.dropdownOpen.set(true);
      }
   }

   /** Close shortly after blur so a result click (mousedown) still registers. */
   public scheduleClose(): void {
      clearTimeout(this.closeTimer);
      this.closeTimer = setTimeout(() => this.dropdownOpen.set(false), 150);
   }

   public clear(): void {
      this.searchString.set('');
      this.results.set(null);
      this.dropdownOpen.set(false);
   }

   public selectUser(user: IUserNameWithId): void {
      clearTimeout(this.closeTimer);
      this.selectedUser.set(user);
      this.searchString.set('');
      this.results.set(null);
      this.dropdownOpen.set(false);
      this.loadSummary();
   }

   public clearSelection(): void {
      this.selectedUser.set(null);
      this.summary.set(null);
      this.nameLookup.set({});
      this.summarySubscription?.unsubscribe();
   }

   public setDaysBack(value: number): void {
      this.store.dispatch(new SetVoteDaysBack(value));
   }

   public loadSummary(): void {
      const user = this.selectedUser();
      if (!user) {
         return;
      }
      this.summary.set(null);
      this.nameLookup.set({});
      this.summarySubscription?.unsubscribe();
      this.summarySubscription = this.voteService
         .getUserVoteSummary(user.userId, this.daysBack())
         .pipe(monitorSignal(this.summaryMonitor), takeUntilDestroyed(this.destroyRef))
         .subscribe((summary) => {
            this.summary.set(summary);
            this.resolveCounterpartyNames(summary);
         });
   }

   private resolveCounterpartyNames(summary: IUserVoteSummary): void {
      const ids = Array.from(
         new Set([
            ...Object.keys(summary.receivedUpvotesByUser ?? {}),
            ...Object.keys(summary.receivedDownvotesByUser ?? {}),
            ...Object.keys(summary.givenUpvotesByUser ?? {}),
            ...Object.keys(summary.givenDownvotesByUser ?? {}),
         ]),
      );
      if (ids.length === 0) {
         return;
      }
      this.userDataService
         .getBulkUserInfo(ids)
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe((users) => {
            const lookup: Record<string, { name: string; userName: string }> = {};
            for (const user of users ?? []) {
               lookup[user.userId] = {
                  name:
                     user.customName ||
                     user.lastKnownNames?.displayName ||
                     user.lastKnownNames?.userName ||
                     user.userId,
                  userName: user.lastKnownNames?.userName ?? '',
               };
            }
            this.nameLookup.set(lookup);
         });
   }
}
