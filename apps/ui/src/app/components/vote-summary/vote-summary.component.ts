import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { IForumVoteRelations, IUserNameWithId, IUserVoteSummary, IWatchedForum } from '@app/interfaces';
import { SetVoteDaysBack } from '@app/store/vote/vote.actions';
import { VoteState } from '@app/store/vote/vote.state';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { Store } from '@ngxs/store';
import { EssentialDataService } from '@services/data/essential-data.service';
import { UserDataService } from '@services/data/user-data.service';
import { VoteService } from '@services/data/vote.service';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged, filter, map, switchMap, take, tap } from 'rxjs/operators';

import { ProfilePictureDirective } from '../../directives/profile-picture.directive';
import { ForumGlyphComponent } from '../forum-glyph/forum-glyph.component';
import { RangeSelectorComponent } from '../range-selector/range-selector.component';
import { UiSegmentedComponent, UiSegmentedOption } from '../ui/segmented/ui-segmented.component';
import { UserBadgeComponent } from '../user-badge/user-badge.component';
import { VoteForumMesh3dComponent } from './vote-forum-mesh-3d/vote-forum-mesh-3d.component';
import { VoteForumNetworkComponent } from './vote-forum-network/vote-forum-network.component';
import { buildForumRelationGraph, VoteFilter } from './vote-relations';
import { VoteSummaryChartComponent } from './vote-summary-chart/vote-summary-chart.component';
import { VoteSummaryGraph3dComponent } from './vote-summary-graph-3d/vote-summary-graph-3d.component';

type NameLookup = Record<string, { name: string; userName: string }>;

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
      ForumGlyphComponent,
      RangeSelectorComponent,
      UiSegmentedComponent,
      UserBadgeComponent,
      VoteSummaryChartComponent,
      VoteSummaryGraph3dComponent,
      VoteForumNetworkComponent,
      VoteForumMesh3dComponent,
   ],
})
export class VoteSummaryComponent {
   private readonly userDataService = inject(UserDataService);
   private readonly voteService = inject(VoteService);
   private readonly essentialData = inject(EssentialDataService);
   private readonly store = inject(Store);
   private readonly router = inject(Router);
   private readonly route = inject(ActivatedRoute);
   private readonly destroyRef = inject(DestroyRef);
   private readonly searchRequests$ = new Subject<string>();

   /** 'user' = one user's summary, 'forum' = whole-forum relations. */
   public readonly dataMode = signal<string>('user');
   public readonly dataModeOptions: UiSegmentedOption[] = [
      { id: 'user', label: 'Felhasználó', icon: ['fas', 'user'] },
      { id: 'forum', label: 'Fórum', icon: ['fas', 'comments'] },
   ];

   /** Which visualization is shown within the active mode. */
   public readonly viewMode = signal<string>('sankey');
   public readonly viewOptions: UiSegmentedOption[] = [
      { id: 'sankey', label: 'Diagram', icon: ['fas', 'diagram-project'] },
      { id: 'graph3d', label: '3D', icon: ['fas', 'cube'] },
   ];

   // --- User mode ---------------------------------------------------------
   public readonly searchString = signal('');
   public readonly results = signal<IUserNameWithId[] | null>(null);
   public readonly dropdownOpen = signal(false);
   public readonly selectedUser = signal<IUserNameWithId | null>(null);
   public readonly summary = signal<IUserVoteSummary | null>(null);
   public readonly nameLookup = signal<NameLookup>({});
   public readonly searchMonitor = createMonitorSignal();
   public readonly summaryMonitor = createMonitorSignal();

   public readonly centerLabel = computed(() => {
      const user = this.selectedUser();
      return user ? user.displayName || user.userName : '';
   });
   public readonly centerUserName = computed(() => this.selectedUser()?.userName ?? '');

   // --- Forum mode --------------------------------------------------------
   public readonly forums = signal<IWatchedForum[]>([]);
   public readonly forumSearch = signal('');
   public readonly forumDropdownOpen = signal(false);
   public readonly selectedForum = signal<IWatchedForum | null>(null);
   public readonly forumRelations = signal<IForumVoteRelations | null>(null);
   public readonly forumNameLookup = signal<NameLookup>({});
   public readonly forumMonitor = createMonitorSignal();

   public readonly forumGraph = computed(() =>
      buildForumRelationGraph(this.forumRelations(), this.voteFilter() as VoteFilter),
   );

   /** Up/down filter for the forum relations (network + 3D mesh). */
   public readonly voteFilter = signal<string>('all');
   public readonly voteFilterOptions: UiSegmentedOption[] = [
      { id: 'all', label: 'Mind' },
      { id: 'up', label: 'Upvote', icon: ['fas', 'arrow-up'] },
      { id: 'down', label: 'Downvote', icon: ['fas', 'arrow-down'] },
   ];
   public readonly filteredForums = computed(() => {
      const term = this.forumSearch().trim().toLowerCase();
      // Only active (non-deactivated) forums are selectable.
      const list = this.forums().filter((f) => !f.deactivated);
      if (!term) {
         return list.slice(0, 50);
      }
      return list
         .filter(
            (f) =>
               (f.name ?? f.disqusID).toLowerCase().includes(term) || f.disqusID.toLowerCase().includes(term),
         )
         .slice(0, 50);
   });

   /** Trailing window in days — persisted in NGXS so it survives reloads. */
   public readonly daysBack = this.store.selectSignal(VoteState.getDaysBack);

   private summarySubscription?: Subscription;
   private forumSubscription?: Subscription;
   private closeTimer?: ReturnType<typeof setTimeout>;
   private forumCloseTimer?: ReturnType<typeof setTimeout>;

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

      this.essentialData
         .getWatchedForums()
         .pipe(takeUntilDestroyed())
         .subscribe((forums) => this.forums.set(forums ?? []));

      // Restore state from a deep link (/vote-summary/:target/:mode/:view).
      this.route.paramMap
         .pipe(take(1), takeUntilDestroyed())
         .subscribe((params) => this.restoreFromRoute(params));
   }

   /** Re-run the active mode's query when the days-back window changes. */
   public onRangeChanged(): void {
      if (this.dataMode() === 'forum') {
         this.loadForumRelations();
      } else {
         this.loadSummary();
      }
   }

   public setDaysBack(value: number): void {
      this.store.dispatch(new SetVoteDaysBack(value));
   }

   public onViewChange(view: string): void {
      this.viewMode.set(view);
      this.syncUrl();
   }

   public onDataModeChange(mode: string): void {
      this.dataMode.set(mode);
      this.syncUrl();
   }

   /** Reflect the current selection in the URL so it can be shared/bookmarked. */
   private syncUrl(): void {
      const mode = this.dataMode();
      const target = mode === 'forum' ? this.selectedForum()?.disqusID : this.selectedUser()?.userId;
      const view = this.viewMode() === 'graph3d' ? '3d' : 'diagram';
      const commands = target ? ['/vote-summary', target, mode, view] : ['/vote-summary'];
      this.router.navigate(commands, { replaceUrl: true });
   }

   /** Apply /vote-summary/:target/:mode/:view params on first load. */
   private restoreFromRoute(params: ParamMap): void {
      const mode = params.get('mode');
      const view = params.get('view');
      const target = params.get('target');
      if (mode === 'user' || mode === 'forum') {
         this.dataMode.set(mode);
      }
      if (view === '3d' || view === 'diagram') {
         this.viewMode.set(view === '3d' ? 'graph3d' : 'sankey');
      }
      if (!target) {
         return;
      }
      if (this.dataMode() === 'forum') {
         this.essentialData
            .getWatchedForums()
            .pipe(take(1), takeUntilDestroyed(this.destroyRef))
            .subscribe((forums) => {
               const forum = (forums ?? []).find((f) => f.disqusID === target);
               if (forum) {
                  this.selectedForum.set(forum);
                  this.loadForumRelations();
               }
            });
      } else {
         this.userDataService
            .getBulkUserInfo([target])
            .pipe(take(1), takeUntilDestroyed(this.destroyRef))
            .subscribe((users) => {
               const user = users?.[0];
               this.selectedUser.set({
                  userId: target,
                  userName: user?.lastKnownNames?.userName ?? '',
                  displayName: user?.lastKnownNames?.displayName ?? user?.customName ?? target,
                  customName: user?.customName ?? null,
               });
               this.loadSummary();
            });
      }
   }

   // --- User search -------------------------------------------------------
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
      this.syncUrl();
   }

   public clearSelection(): void {
      this.selectedUser.set(null);
      this.summary.set(null);
      this.nameLookup.set({});
      this.summarySubscription?.unsubscribe();
      this.syncUrl();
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
            const ids = [
               ...Object.keys(summary.receivedUpvotesByUser ?? {}),
               ...Object.keys(summary.receivedDownvotesByUser ?? {}),
               ...Object.keys(summary.givenUpvotesByUser ?? {}),
               ...Object.keys(summary.givenDownvotesByUser ?? {}),
            ];
            this.resolveNames(ids, this.nameLookup);
         });
   }

   // --- Forum selection ---------------------------------------------------
   public onForumType(): void {
      this.forumDropdownOpen.set(true);
   }

   public openForumDropdown(): void {
      this.forumDropdownOpen.set(true);
   }

   public scheduleForumClose(): void {
      clearTimeout(this.forumCloseTimer);
      this.forumCloseTimer = setTimeout(() => this.forumDropdownOpen.set(false), 150);
   }

   public selectForum(forum: IWatchedForum): void {
      clearTimeout(this.forumCloseTimer);
      this.selectedForum.set(forum);
      this.forumSearch.set('');
      this.forumDropdownOpen.set(false);
      this.loadForumRelations();
      this.syncUrl();
   }

   public clearForum(): void {
      this.selectedForum.set(null);
      this.forumRelations.set(null);
      this.forumNameLookup.set({});
      this.forumSubscription?.unsubscribe();
      this.syncUrl();
   }

   public loadForumRelations(): void {
      const forum = this.selectedForum();
      if (!forum) {
         return;
      }
      this.forumRelations.set(null);
      this.forumNameLookup.set({});
      this.forumSubscription?.unsubscribe();
      this.forumSubscription = this.voteService
         .getForumVoteRelations(forum.disqusID, this.daysBack())
         .pipe(monitorSignal(this.forumMonitor), takeUntilDestroyed(this.destroyRef))
         .subscribe((relations) => {
            this.forumRelations.set(relations);
            this.resolveNames(buildForumRelationGraph(relations).nodeIds, this.forumNameLookup);
         });
   }

   /** Resolve a set of user ids to display names + usernames for avatars. */
   private resolveNames(ids: string[], target: { set: (value: NameLookup) => void }): void {
      const unique = Array.from(new Set(ids));
      if (unique.length === 0) {
         return;
      }
      this.userDataService
         .getBulkUserInfo(unique)
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe((users) => {
            const lookup: NameLookup = {};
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
            target.set(lookup);
         });
   }
}
