import {
   Component,
   DestroyRef,
   OnInit,
   AnimationCallbackEvent,
   computed,
   effect,
   inject,
   signal,
   untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { WatchedForum } from '@app/types/forum.type';
import { User } from '@app/types/user.type';
import { CadreSheetComponent } from '@components/cadre-sheets/cadre-sheet/cadre-sheet.component';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { chunk, deburr, uniq } from '@helpers/array-utils';
import { ANIMATION_EASING, ANIMATION_MS, prefersReducedMotion } from '@helpers/motion';
import { EssentialDataService } from '@services/data/essential-data.service';
import { UserDataService } from '@services/data/user-data.service';
import { LiveDataService } from '@services/live-data.service';
import { ModalWindowService } from '@services/modal-window.service';
import { SafeHtmlPipe } from '@pipes/safe-html.pipe';
import { ActiveUserComponent } from '../active-user/active-user.component';
import { AnimateHeightDirective } from '../../directives/animate-height.directive';
import { FlipListDirective } from '../../directives/flip-list.directive';

const BULK_USER_CHUNK_SIZE = 20;
const CLOCK_TICK_MS = 10_000;
const SKELETON_TILES = Array.from({ length: 8 }, (_, index) => index);

type ForumSection = {
   forumId: string;
   name: string;
   abbr: string;
   icon: string | undefined;
   background: string | undefined;
   foreground: string | undefined;
   total: number;
   users: { userId: string; lastActiveAt: string }[];
};

const normalize = (text: string | null | undefined) => deburr((text ?? '').toLowerCase());

const collator = new Intl.Collator('hu', { sensitivity: 'base' });

const displayNameOf = (user: User | null | undefined, userId: string) =>
   user?.customName || user?.lastKnownNames?.displayName || user?.lastKnownNames?.userName || userId;

const userMatches = (user: User | null | undefined, userId: string, query: string) => {
   if (!user) {
      return userId.toLowerCase() === query;
   }
   return [
      user.customName,
      user.lastKnownNames?.displayName,
      user.lastKnownNames?.userName,
      user.userId,
   ].some((text) => normalize(text).includes(query));
};

@Component({
   selector: 'regor-last-active-users',
   templateUrl: './last-active-users.component.html',
   styleUrl: './last-active-users.component.scss',
   imports: [ActiveUserComponent, AnimateHeightDirective, FaIconComponent, FlipListDirective, SafeHtmlPipe],
})
export class LastActiveUsersComponent implements OnInit {
   private readonly destroyRef = inject(DestroyRef);
   private readonly essentialDataService = inject(EssentialDataService);
   private readonly liveDataService = inject(LiveDataService);
   private readonly modalWindowService = inject(ModalWindowService);
   private readonly userDataService = inject(UserDataService);
   private readonly requestedUserIds = new Set<string>();

   private readonly watchedForums = signal<WatchedForum[] | null>(null);
   private readonly users = signal<ReadonlyMap<string, User | null>>(new Map());

   public readonly skeletonTiles = SKELETON_TILES;
   public readonly snapshot = this.liveDataService.recentActiveUsers;
   public readonly connected = this.liveDataService.connected;
   public readonly now = signal(Date.now());
   public readonly query = signal('');

   public readonly loading = computed(() => this.snapshot() === null || this.watchedForums() === null);
   public readonly normalizedQuery = computed(() => normalize(this.query().trim()));
   public readonly totalUsers = computed(() =>
      (this.snapshot()?.forums ?? []).reduce((sum, forum) => sum + forum.users.length, 0),
   );
   public readonly allUserIds = computed(() =>
      uniq((this.snapshot()?.forums ?? []).flatMap((forum) => forum.users.map((user) => user.userId))),
   );

   public readonly sections = computed<ForumSection[]>(() => {
      const snapshot = this.snapshot();
      const watched = this.watchedForums();
      if (!snapshot || !watched) {
         return [];
      }
      const query = this.normalizedQuery();
      const users = this.users();
      const activeByForum = new Map(snapshot.forums.map((forum) => [forum.forumId, forum.users]));
      const knownForums = new Set(watched.map((forum) => forum.disqusID));
      const forums = [
         ...watched.filter((forum) => !forum.deactivated || activeByForum.has(forum.disqusID)),
         ...snapshot.forums
            .filter((forum) => !knownForums.has(forum.forumId))
            .map((forum) => ({ disqusID: forum.forumId }) as WatchedForum),
      ];

      return forums
         .map<ForumSection>((forum) => {
            const active = (activeByForum.get(forum.disqusID) ?? [])
               .map((user) => ({ ...user, time: Date.parse(user.lastActiveAt) || 0 }))
               .sort(
                  (a, b) =>
                     b.time - a.time ||
                     collator.compare(
                        displayNameOf(users.get(a.userId), a.userId),
                        displayNameOf(users.get(b.userId), b.userId),
                     ) ||
                     a.userId.localeCompare(b.userId),
               )
               .map(({ userId, lastActiveAt }) => ({ userId, lastActiveAt }));
            const name = forum.name || forum.disqusID;
            return {
               forumId: forum.disqusID,
               name,
               abbr: name.substring(0, 2),
               icon: forum.visualData?.icon,
               background: forum.visualData?.backgroundColor,
               foreground: forum.visualData?.foregroundColor,
               total: active.length,
               users: query
                  ? active.filter((user) => userMatches(users.get(user.userId), user.userId, query))
                  : active,
            };
         })
         .filter((section) => !query || section.users.length > 0)
         .sort((a, b) => collator.compare(a.name, b.name) || a.forumId.localeCompare(b.forumId));
   });

   public readonly matchedUsers = computed(() =>
      this.sections().reduce((sum, section) => sum + section.users.length, 0),
   );

   constructor() {
      effect(() => {
         const userIds = this.allUserIds();
         untracked(() => this.loadMissingUsers(userIds));
      });
      const clock = setInterval(() => this.now.set(Date.now()), CLOCK_TICK_MS);
      this.destroyRef.onDestroy(() => {
         clearInterval(clock);
         this.liveDataService.stopRecentActiveUsers();
      });
   }

   public ngOnInit() {
      this.essentialDataService
         .getWatchedForums()
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe((forums) => this.watchedForums.set(forums ?? []));
      this.liveDataService.startRecentActiveUsers().catch(() => {
         // The socket keeps reconnecting and joins the room on connect.
      });
   }

   public userOf(userId: string) {
      return this.users().get(userId);
   }

   public collapseSection(event: AnimationCallbackEvent) {
      const element = event.target as HTMLElement;
      if (prefersReducedMotion()) {
         event.animationComplete();
         return;
      }
      const collapsed = {
         height: '0px',
         paddingTop: '0px',
         paddingBottom: '0px',
         marginBottom: '0px',
         borderTopWidth: '0px',
         borderBottomWidth: '0px',
         opacity: 0,
      };
      element
         .animate(
            [
               { height: `${element.getBoundingClientRect().height}px`, overflow: 'hidden', opacity: 1 },
               { ...collapsed, overflow: 'hidden' },
            ],
            { duration: ANIMATION_MS, easing: ANIMATION_EASING, fill: 'forwards' },
         )
         .finished.then(
            () => event.animationComplete(),
            () => event.animationComplete(),
         );
   }

   public setQuery(value: string) {
      this.query.set(value);
   }

   public openUser(userId: string) {
      this.modalWindowService.showModalWindow<CadreSheetComponent>(
         CadreSheetComponent,
         { displayedInDialog: true, userId },
         'side',
         'Felhasználó',
      );
   }

   private loadMissingUsers(userIds: string[]) {
      const missing = userIds.filter((userId) => !this.requestedUserIds.has(userId));
      chunk(missing, BULK_USER_CHUNK_SIZE).forEach((ids) => {
         ids.forEach((id) => this.requestedUserIds.add(id));
         this.userDataService
            .getBulkUserInfo(ids)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
               next: (found) =>
                  this.users.update((current) => {
                     const next = new Map(current);
                     ids.forEach((id) => next.set(id, found.find((user) => user.userId === id) ?? null));
                     return next;
                  }),
               error: () => ids.forEach((id) => this.requestedUserIds.delete(id)),
            });
      });
   }
}
