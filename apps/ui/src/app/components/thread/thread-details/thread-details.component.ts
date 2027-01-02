import { DatePipe } from '@angular/common';
import { Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { ForumInteractionMesh3dComponent } from '@components/interactions/forum-interaction-mesh-3d/forum-interaction-mesh-3d.component';
import { ThreadUser, Thread } from '@app/types/thread.type';
import {
   buildTimelineAxis,
   sumUser,
   toThreadAnalysis,
   toThreadRelations,
   toTimelineBars,
   toTimelineSpans,
} from '@helpers/thread-activity.helper';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { ThreadDataService } from '@services/data/thread-data.service';
import { LiveDataService } from '@services/live-data.service';
import { format } from 'date-fns';
import { debounceTime, filter, map } from 'rxjs/operators';
import { fromEvent } from 'rxjs';
import { ThreadHeroComponent } from '../thread-hero/thread-hero.component';
import { ThreadCommentShareComponent } from './thread-comment-share.component';
import { ThreadPlacesComponent } from './thread-places.component';
import { ThreadUserRowComponent } from './thread-user-row.component';

const PAGE_SIZE = 30;
/** Quiet time after the last live tick before the page data is reloaded. */
const LIVE_RELOAD_DEBOUNCE_MS = 5_000;
/** Narrowest bar of the user timelines, px. */
const MIN_BAR_SLOT = 4;
/** Widest a bar of the user timelines is drawn, px. */
const MAX_BAR_PX = 8;
/** From this width the user timelines use 1-minute buckets. */
const FINE_BUCKETS_QUERY = '(min-width: 992px)';

type UserSort = 'activity' | 'comments' | 'votes' | 'received' | 'first';

const SORTS: { key: UserSort; label: string; score: (user: ThreadUser) => number }[] = [
   {
      key: 'activity',
      label: 'Aktivitás',
      score: (u) => {
         const t = sumUser(u);
         return t.comments + t.upvotes + t.downvotes;
      },
   },
   { key: 'comments', label: 'Komment', score: (u) => sumUser(u).comments },
   {
      key: 'votes',
      label: 'Szavazott',
      score: (u) => {
         const t = sumUser(u);
         return t.upvotes + t.downvotes;
      },
   },
   {
      key: 'received',
      label: 'Kapott',
      score: (u) => u.receivedUpvotes + u.receivedDownvotes + u.receivedReplies,
   },
   { key: 'first', label: 'Érkezés', score: (u) => -Date.parse(u.buckets[0].bucket) },
];

/** Everything about one thread: its header (with the activity histogram) and what each participant did in it. */
@Component({
   selector: 'regor-thread-details',
   templateUrl: './thread-details.component.html',
   styleUrls: ['./thread-details.component.scss'],
   imports: [
      DatePipe,
      FaIconComponent,
      ForumInteractionMesh3dComponent,
      ThreadCommentShareComponent,
      ThreadHeroComponent,
      ThreadPlacesComponent,
      ThreadUserRowComponent,
   ],
})
export class ThreadDetailsComponent {
   private readonly threadData = inject(ThreadDataService);
   private readonly liveData = inject(LiveDataService);

   public readonly threadId = toSignal(inject(ActivatedRoute).paramMap.pipe(map((p) => p.get('threadId'))));

   private readonly fineBuckets = window.matchMedia(FINE_BUCKETS_QUERY);
   private readonly wide = toSignal(
      fromEvent<MediaQueryListEvent>(this.fineBuckets, 'change').pipe(map((e) => e.matches)),
      { initialValue: this.fineBuckets.matches },
   );
   private readonly bucketMinutes = computed(() => (this.wide() ? 1 : 10));

   private readonly threadResource = rxResource({
      params: () => this.threadId(),
      stream: ({ params }) => this.threadData.getThread(params),
   });
   private readonly activityResource = rxResource({
      params: () => {
         const threadId = this.threadId();
         return threadId ? { threadId, bucketMinutes: this.bucketMinutes() } : undefined;
      },
      stream: ({ params }) => this.threadData.getThreadUserActivity(params.threadId, params.bucketMinutes),
   });

   /** The thread of the card that opened the page, shown until the request answers. */
   private readonly linkedThread = inject(Router).currentNavigation()?.extras.state?.['thread'] as
      Thread | undefined;

   public readonly thread = computed(() => {
      if (this.threadResource.hasValue()) {
         return this.threadResource.value();
      }
      return this.linkedThread?.threadId === this.threadId() ? this.linkedThread : null;
   });
   public readonly failed = computed(() => this.threadResource.status() === 'error');
   public readonly activityFailed = computed(() => this.activityResource.status() === 'error');
   public readonly users = computed(() =>
      this.activityResource.hasValue() ? this.activityResource.value().users : null,
   );
   /** Who reacted to whom in the thread; unchanged relations keep the same object, so the mesh is not rebuilt. */
   public readonly relations = computed(() => toThreadRelations(this.users() ?? []), {
      equal: (a, b) => JSON.stringify(a) === JSON.stringify(b),
   });
   public readonly hasRelations = computed(() =>
      Object.values(this.relations()).some((m) => Object.keys(m).length),
   );
   public readonly analysis = computed(() => {
      const users = this.users();
      return users ? toThreadAnalysis(users) : null;
   });


   public readonly totals = computed(() => {
      const sums = (this.users() ?? []).map(sumUser);
      const total = (pick: (t: ReturnType<typeof sumUser>) => number) =>
         sums.reduce((sum, t) => sum + pick(t), 0);
      return {
         commenters: sums.filter((t) => t.comments).length,
         comments: total((t) => t.comments),
         upvotes: total((t) => t.upvotes),
         downvotes: total((t) => t.downvotes),
      };
   });

   public readonly windows = computed(() =>
      (this.thread()?.streamingTimeWindows ?? [])
         .map((w) => ({
            from: w.from,
            to: w.to,
            duration: formatDuration(Date.parse(w.to) - Date.parse(w.from)),
         }))
         .reverse(),
   );

   public readonly sorts = SORTS;
   public readonly sort = signal<UserSort>('activity');
   public readonly shown = signal(PAGE_SIZE);
   public readonly sortedUsers = computed(() => {
      const { score } = SORTS.find((s) => s.key === this.sort())!;
      return (this.users() ?? [])
         .map((user) => ({ user, score: score(user) }))
         .sort((a, b) => b.score - a.score)
         .map((entry) => entry.user);
   });
   public readonly visibleUsers = computed(() => this.sortedUsers().slice(0, this.shown()));

   private readonly places = viewChild(ThreadPlacesComponent);
   private readonly axisElement = viewChild<ElementRef<HTMLElement>>('axisTrack');
   public readonly axisWidth = signal(0);
   public readonly axis = computed(() => {
      const width = this.axisWidth();
      return width
         ? buildTimelineAxis(
              this.users() ?? [],
              this.thread()?.created,
              this.thread()?.streamingTimeWindows ?? [],
              Math.floor(width / MIN_BAR_SLOT),
              this.bucketMinutes(),
           )
         : null;
   });
   public readonly streams = computed(() => {
      const axis = this.axis();
      return axis ? toTimelineSpans(this.thread()?.streamingTimeWindows ?? [], axis) : [];
   });
   /** Labels from the newest (left) to the oldest (right) end of the axis. */
   public readonly axisLabels = computed(() => {
      const axis = this.axis();
      if (!axis) {
         return [];
      }
      const span = axis.step * axis.count;
      const pattern = span > 24 * 3_600_000 ? 'MM.dd. HH:mm' : 'HH:mm';
      return [1, 0.5, 0].map((at) => format(axis.start + span * at, pattern));
   });
   public readonly maxima = computed(() => {
      const axis = this.axis();
      const bars = axis ? (this.users() ?? []).flatMap((u) => toTimelineBars(u, axis)) : [];
      return {
         comments: bars.reduce((max, b) => Math.max(max, b.comments), 1),
         votes: bars.reduce((max, b) => Math.max(max, b.upvotes + b.downvotes), 1),
      };
   });
   public readonly barWidth = computed(() => {
      const axis = this.axis();
      return axis ? Math.min(0.7, (MAX_BAR_PX * axis.count) / this.axisWidth()) : 0.7;
   });

   constructor() {
      effect((onCleanup) => {
         const element = this.axisElement()?.nativeElement;
         if (!element) {
            return;
         }
         const observer = new ResizeObserver(([entry]) =>
            this.axisWidth.set(Math.floor(entry.contentRect.width)),
         );
         observer.observe(element);
         onCleanup(() => observer.disconnect());
      });

      effect(() => {
         this.threadId();
         this.shown.set(PAGE_SIZE);
      });

      this.liveData.tickEvents
         .pipe(
            filter((e) => e.threadId === this.threadId() && e.eventType !== 'TYPING'),
            debounceTime(LIVE_RELOAD_DEBOUNCE_MS),
            takeUntilDestroyed(),
         )
         .subscribe(() => {
            this.threadResource.reload();
            this.activityResource.reload();
            this.places()?.reload();
         });
   }

   public showMore() {
      this.shown.update((shown) => shown + PAGE_SIZE);
   }
}

function formatDuration(ms: number): string {
   const minutes = Math.max(1, Math.round(ms / 60_000));
   const hours = Math.floor(minutes / 60);
   return hours ? `${hours} ó ${minutes % 60} p` : `${minutes} p`;
}
