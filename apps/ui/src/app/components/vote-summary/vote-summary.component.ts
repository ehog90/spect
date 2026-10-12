import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { IUserNameWithId, IUserVoteSummary } from '@app/interfaces';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { UserDataService } from '@services/data/user-data.service';
import { VoteService } from '@services/data/vote.service';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { Subject, Subscription } from 'rxjs';
import { filter, map, switchMap, tap } from 'rxjs/operators';

import { ProfilePictureDirective } from '../../directives/profile-picture.directive';
import { RangeSelectorComponent } from '../range-selector/range-selector.component';
import { UserBadgeComponent } from '../user-badge/user-badge.component';
import { VoteSummaryChartComponent } from './vote-summary-chart/vote-summary-chart.component';

@Component({
   selector: 'regor-vote-summary',
   templateUrl: './vote-summary.component.html',
   styleUrl: './vote-summary.component.scss',
   changeDetection: ChangeDetectionStrategy.OnPush,
   imports: [
      FaIconComponent,
      FormsModule,
      ProfilePictureDirective,
      RangeSelectorComponent,
      UserBadgeComponent,
      VoteSummaryChartComponent,
   ],
})
export class VoteSummaryComponent {
   private readonly userDataService = inject(UserDataService);
   private readonly voteService = inject(VoteService);
   private readonly destroyRef = inject(DestroyRef);
   private readonly searchRequests$ = new Subject<string>();

   public readonly searchString = signal('');
   public readonly results = signal<IUserNameWithId[] | null>(null);
   public readonly selectedUser = signal<IUserNameWithId | null>(null);
   public readonly daysBack = signal(7);
   public readonly summary = signal<IUserVoteSummary | null>(null);
   public readonly nameLookup = signal<Record<string, string>>({});

   public readonly centerLabel = computed(() => {
      const user = this.selectedUser();
      return user ? user.displayName || user.userName : '';
   });

   public readonly searchMonitor = createMonitorSignal();
   public readonly summaryMonitor = createMonitorSignal();

   private summarySubscription?: Subscription;

   constructor() {
      this.searchRequests$
         .pipe(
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

   public search(): void {
      const term = this.searchString().trim();
      if (!term) {
         this.results.set(null);
         return;
      }
      this.searchRequests$.next(term);
   }

   public clear(): void {
      this.searchString.set('');
      this.results.set(null);
   }

   public selectUser(user: IUserNameWithId): void {
      this.selectedUser.set(user);
      this.results.set(null);
      this.loadSummary();
   }

   public clearSelection(): void {
      this.selectedUser.set(null);
      this.summary.set(null);
      this.nameLookup.set({});
      this.summarySubscription?.unsubscribe();
   }

   public setDaysBack(value: number): void {
      this.daysBack.set(value);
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
            const lookup: Record<string, string> = {};
            for (const user of users ?? []) {
               lookup[user.userId] =
                  user.customName || user.lastKnownNames?.displayName || user.lastKnownNames?.userName;
            }
            this.nameLookup.set(lookup);
         });
   }
}
