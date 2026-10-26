import {
   ChangeDetectionStrategy,
   Component,
   DestroyRef,
   ElementRef,
   ViewChild,
   computed,
   inject,
   signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import {
   IForumVoteRelations,
   IUserNameWithId,
   IUserVoteSummary,
   IVotesTimeline,
   IWatchedForum,
} from '@app/interfaces';
import {
   SetVoteDaysBack,
   SetVoteConnectionLimit,
   SetVoteShowUp,
   SetVoteShowDown,
   SetVoteShowReply,
   SetVoteForumView,
   SetVoteReplayMinutes,
} from '@app/store/vote/vote.actions';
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
import { ForumInteractionMesh3dComponent } from './forum-interaction-mesh-3d/forum-interaction-mesh-3d.component';
import { ForumInteractionReplay3dComponent } from './forum-interaction-replay-3d/forum-interaction-replay-3d.component';
import { buildForumRelationGraph } from './interaction-relations';
import { InteractionChartComponent } from './interaction-chart/interaction-chart.component';
import { InteractionGraph3dComponent } from './interaction-graph-3d/interaction-graph-3d.component';

type NameLookup = Record<string, { name: string; userName: string }>;

@Component({
   selector: 'regor-interactions',
   templateUrl: './interactions.component.html',
   styleUrl: './interactions.component.scss',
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
      InteractionChartComponent,
      InteractionGraph3dComponent,
      ForumInteractionMesh3dComponent,
      ForumInteractionReplay3dComponent,
   ],
})
export class InteractionsComponent {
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
      buildForumRelationGraph(
         this.forumRelations(),
         {
            up: this.showUp(),
            down: this.showDown(),
            reply: this.showReply(),
         },
         this.connectionLimit(),
      ),
   );

   /** Independent edge-type toggles for the forum relations view — persisted. */
   public readonly showUp = this.store.selectSignal(VoteState.getShowUp);
   public readonly showDown = this.store.selectSignal(VoteState.getShowDown);
   public readonly showReply = this.store.selectSignal(VoteState.getShowReply);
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

   /** Max relations/profiles drawn — persisted in NGXS, driven by the mesh slider. */
   public readonly connectionLimit = this.store.selectSignal(VoteState.getConnectionLimit);

   // --- Forum view toggle (mesh vs live replay) ----------------------------
   public readonly forumView = this.store.selectSignal(VoteState.getForumView);
   public readonly replayMinutes = this.store.selectSignal(VoteState.getReplayMinutes);

   public readonly forumViewOptions: UiSegmentedOption[] = [
      { id: 'mesh', label: 'Kapcsolatok', icon: ['fas', 'diagram-project'] },
      { id: 'replay', label: 'Élő', icon: ['fas', 'tower-broadcast'] },
   ];

   public readonly forumTimeline = signal<IVotesTimeline | null>(null);
   public readonly forumTimelineNameLookup = signal<NameLookup>({});
   public readonly forumTimelineMonitor = createMonitorSignal();
   private timelineSubscription?: Subscription;

   // --- Keyboard navigation for dropdowns -----------------------------------
   public readonly activeUserIndex = signal(-1);
   public readonly activeForumIndex = signal(-1);

   public readonly activeUserOptionId = computed(() => {
      const idx = this.activeUserIndex();
      const users = this.results();
      if (idx < 0 || !users?.[idx]) return null;
      return `user-opt-${users[idx].userId}`;
   });

   public readonly activeForumOptionId = computed(() => {
      const idx = this.activeForumIndex();
      const forums = this.filteredForums();
      if (idx < 0 || !forums?.[idx]) return null;
      return `forum-opt-${forums[idx].disqusID}`;
   });

   private summarySubscription?: Subscription;
   private forumSubscription?: Subscription;
   private closeTimer?: ReturnType<typeof setTimeout>;
   private forumCloseTimer?: ReturnType<typeof setTimeout>;

   @ViewChild('searchInput') private searchInput?: ElementRef<HTMLInputElement>;
   @ViewChild('forumSearchInput') private forumSearchInput?: ElementRef<HTMLInputElement>;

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

   public setConnectionLimit(value: number): void {
      this.store.dispatch(new SetVoteConnectionLimit(value));
   }

   public onVoteFilterToggle(type: 'up' | 'down' | 'reply'): void {
      if (type === 'up') this.store.dispatch(new SetVoteShowUp(!this.showUp()));
      else if (type === 'down') this.store.dispatch(new SetVoteShowDown(!this.showDown()));
      else this.store.dispatch(new SetVoteShowReply(!this.showReply()));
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
      const view = mode === 'forum' ? this.forumView() : this.viewMode() === 'graph3d' ? '3d' : 'diagram';
      const commands = target ? ['/interactions', target, mode, view] : ['/interactions'];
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
      if (mode === 'forum') {
         if (view === 'replay') {
            this.store.dispatch(new SetVoteForumView('replay'));
         } else if (view === 'mesh' || view === '3d') {
            this.store.dispatch(new SetVoteForumView('mesh'));
         }
      } else {
         if (view === '3d') this.viewMode.set('graph3d');
         else if (view === 'diagram') this.viewMode.set('sankey');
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
                  if (this.forumView() === 'replay') {
                     this.loadForumTimeline();
                  }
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
      this.closeTimer = setTimeout(() => {
         this.dropdownOpen.set(false);
         this.activeUserIndex.set(-1);
      }, 150);
   }

   public cancelClose(): void {
      clearTimeout(this.closeTimer);
   }

   public clear(): void {
      this.searchString.set('');
      this.results.set(null);
      this.dropdownOpen.set(false);
      this.activeUserIndex.set(-1);
   }

   public onSearchKeydown(event: KeyboardEvent): void {
      const results = this.results();
      if (!this.dropdownOpen()) {
         if (event.key === 'Escape') this.dropdownOpen.set(false);
         return;
      }
      const count = results?.length ?? 0;
      switch (event.key) {
         case 'ArrowDown':
            event.preventDefault();
            this.activeUserIndex.update((i) => Math.min(i + 1, count - 1));
            this.scrollUserOptionIntoView();
            break;
         case 'ArrowUp':
            event.preventDefault();
            this.activeUserIndex.update((i) => Math.max(i - 1, -1));
            this.scrollUserOptionIntoView();
            break;
         case 'Enter': {
            const idx = this.activeUserIndex();
            if (idx >= 0 && results?.[idx]) {
               event.preventDefault();
               this.selectUser(results[idx]);
            }
            break;
         }
         case 'Escape':
            event.preventDefault();
            this.dropdownOpen.set(false);
            this.activeUserIndex.set(-1);
            break;
      }
   }

   public onOptionKeydown(event: KeyboardEvent, user: IUserNameWithId): void {
      if (event.key === 'Enter' || event.key === ' ') {
         event.preventDefault();
         this.selectUser(user);
      } else if (event.key === 'Escape') {
         event.preventDefault();
         this.dropdownOpen.set(false);
         this.activeUserIndex.set(-1);
         this.searchInput?.nativeElement.focus();
      }
   }

   private scrollUserOptionIntoView(): void {
      setTimeout(() => {
         const el = document.getElementById(`user-opt-${this.results()?.[this.activeUserIndex()]?.userId}`);
         el?.scrollIntoView({ block: 'nearest' });
      }, 0);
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
      this.forumCloseTimer = setTimeout(() => {
         this.forumDropdownOpen.set(false);
         this.activeForumIndex.set(-1);
      }, 150);
   }

   public cancelForumClose(): void {
      clearTimeout(this.forumCloseTimer);
   }

   public onForumKeydown(event: KeyboardEvent): void {
      const forums = this.filteredForums();
      if (!this.forumDropdownOpen()) {
         if (event.key === 'Escape') this.forumDropdownOpen.set(false);
         return;
      }
      const count = forums.length;
      switch (event.key) {
         case 'ArrowDown':
            event.preventDefault();
            this.activeForumIndex.update((i) => Math.min(i + 1, count - 1));
            this.scrollForumOptionIntoView();
            break;
         case 'ArrowUp':
            event.preventDefault();
            this.activeForumIndex.update((i) => Math.max(i - 1, -1));
            this.scrollForumOptionIntoView();
            break;
         case 'Enter': {
            const idx = this.activeForumIndex();
            if (idx >= 0 && forums[idx]) {
               event.preventDefault();
               this.selectForum(forums[idx]);
            }
            break;
         }
         case 'Escape':
            event.preventDefault();
            this.forumDropdownOpen.set(false);
            this.activeForumIndex.set(-1);
            break;
      }
   }

   public onForumOptionKeydown(event: KeyboardEvent, forum: IWatchedForum): void {
      if (event.key === 'Enter' || event.key === ' ') {
         event.preventDefault();
         this.selectForum(forum);
      } else if (event.key === 'Escape') {
         event.preventDefault();
         this.forumDropdownOpen.set(false);
         this.activeForumIndex.set(-1);
         this.forumSearchInput?.nativeElement.focus();
      }
   }

   private scrollForumOptionIntoView(): void {
      setTimeout(() => {
         const el = document.getElementById(
            `forum-opt-${this.filteredForums()[this.activeForumIndex()]?.disqusID}`,
         );
         el?.scrollIntoView({ block: 'nearest' });
      }, 0);
   }

   public selectForum(forum: IWatchedForum): void {
      clearTimeout(this.forumCloseTimer);
      this.selectedForum.set(forum);
      this.forumSearch.set('');
      this.forumDropdownOpen.set(false);
      this.loadForumRelations();
      if (this.forumView() === 'replay') {
         this.loadForumTimeline();
      }
      this.syncUrl();
   }

   public clearForum(): void {
      this.selectedForum.set(null);
      this.forumRelations.set(null);
      this.forumNameLookup.set({});
      this.forumTimeline.set(null);
      this.forumTimelineNameLookup.set({});
      this.forumSubscription?.unsubscribe();
      this.timelineSubscription?.unsubscribe();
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

   /** Load the timeline for the live replay view. */
   public loadForumTimeline(): void {
      const forum = this.selectedForum();
      if (!forum) {
         return;
      }
      this.forumTimeline.set(null);
      this.forumTimelineNameLookup.set({});
      this.timelineSubscription?.unsubscribe();
      this.timelineSubscription = this.voteService
         .getVotesTimeline(forum.disqusID, this.replayMinutes())
         .pipe(monitorSignal(this.forumTimelineMonitor), takeUntilDestroyed(this.destroyRef))
         .subscribe((tl) => {
            this.forumTimeline.set(tl);
            // Collect all user ids from the timeline events
            const ids: string[] = [];
            for (const ev of tl.events) {
               if (ev.type === 'vote') {
                  ids.push(ev.voterUserId, ev.recipientUserId);
               } else if (ev.type === 'reply') {
                  ids.push(ev.authorUserId);
                  if (ev.recipientUserId) ids.push(ev.recipientUserId);
               } else {
                  ids.push(ev.authorUserId);
               }
            }
            this.resolveNames(ids, this.forumTimelineNameLookup);
         });
   }

   /** Switch between the static relations mesh and the live replay view. */
   public onForumViewChange(view: string): void {
      this.store.dispatch(new SetVoteForumView(view as 'mesh' | 'replay'));
      if (view === 'replay' && this.selectedForum() && !this.forumTimeline()) {
         this.loadForumTimeline();
      }
      this.syncUrl();
   }

   /** Update the replay window and reload. */
   public onReplayMinutesChange(minutes: number): void {
      this.store.dispatch(new SetVoteReplayMinutes(minutes));
      this.loadForumTimeline();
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
