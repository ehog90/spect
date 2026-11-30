import {
   ChangeDetectionStrategy,
   Component,
   DestroyRef,
   computed,
   effect,
   inject,
   input,
   model,
   output,
   signal,
   untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { ChatCommentSearch } from '@app/types/chat.type';
import { buildBeforeCursor } from '@app/utils/comment-cursor';
import { positiveTexts } from '@helpers/comment-query.helper';
import type { Comment } from '@app/types/comment.type';
import { CommentSearchContext, type CommentSearchContextData } from '@app/entities/comment-search-context';
import { CommentDataService, REGORING_SEARCH } from '@services/data/comment-data.service';
import { EssentialDataService } from '@services/data/essential-data.service';
import type { Subscription } from 'rxjs';
import { ChatCollapseDirective } from './chat-collapse.directive';
import { CompactCommentComponent } from '../common/compact-comment/compact-comment.component';
import { ForumGlyphComponent } from '../forum-glyph/forum-glyph.component';
import { CommentQueryViewComponent } from '../search/comment-query-view/comment-query-view.component';
import { UserBadgeComponent } from '../user-badge/user-badge.component';

/** Comments shown before "még N"; the stream still loads up to the block's limit. */
const PREVIEW = 5;
/** Used when the block names no limit. */
const DEFAULT_LIMIT = 20;
const SKELETONS = [0, 1, 2];
/** Makes the ids of the collapsible bodies unique. */
let nextInstance = 0;

export type ChatSearchKind = 'comments' | 'regorings';

/** `idle`: folded since the start, nothing fetched yet. `cancelled`: the user stopped the stream; it can be continued from the last comment. */
type SearchState = 'idle' | 'streaming' | 'done' | 'cancelled' | 'error';

/**
 * A `commentSearches` or `regoringSearches` block (`kind`): the query it runs (text query, authors, forums, limit) on top, and the matching comments
 * streamed from `GET /api/comments/search-v2-sse` (or `search-regorings-sse`), stacked as the chronology's cards. The stream can be stopped, which
 * closes it on the server too, and continued later.
 */
@Component({
   selector: 'regor-chat-comment-search',
   templateUrl: './chat-comment-search.component.html',
   styleUrl: './chat-comment-search.component.scss',
   imports: [
      RouterLink,
      FaIconComponent,
      CompactCommentComponent,
      ForumGlyphComponent,
      UserBadgeComponent,
      CommentQueryViewComponent,
      ChatCollapseDirective,
   ],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatCommentSearchComponent {
   private readonly commentData = inject(CommentDataService);
   private readonly forums = toSignal(inject(EssentialDataService).getWatchedForums(), { initialValue: [] });

   public readonly search = input.required<ChatCommentSearch>();
   /** Regorings have the same block but no search page. */
   public readonly kind = input<ChatSearchKind>('comments');
   /** A user badge was clicked: open that user's cadre sheet. */
   public readonly userOpened = output<string>();

   public readonly state = signal<SearchState>('idle');
   public readonly comments = signal<Comment[]>([]);
   public readonly showAll = signal(false);
   /** Folded, only the header shows; a stream that runs keeps going. A search folded from the start waits until opened. */
   public readonly open = model(true);
   public readonly bodyId = `ccs-body-${nextInstance++}`;
   /** The server's plain-text `400` reason when it rejected the query. */
   public readonly rejection = signal<string | null>(null);
   public readonly skeletons = SKELETONS;

   /** Hungarian nouns of the block: "Kommentek" / "Regorozások". */
   public readonly labels = computed(() =>
      this.kind() === 'regorings'
         ? {
              title: 'Regorozások',
              aria: 'Regorozás találatok',
              noun: 'regorozás',
              empty: 'regorozás',
           }
         : {
              title: 'Kommentek',
              aria: 'Komment találatok',
              noun: 'komment',
              empty: 'komment',
           },
   );

   public readonly query = computed(() => this.search().query ?? null);
   public readonly userIds = computed(() => this.search().userIds ?? []);
   public readonly forumIds = computed(() => this.search().forumIds ?? []);
   /** No criteria at all: the newest comments of all forums. */
   public readonly unfiltered = computed(
      () => !this.query() && this.userIds().length === 0 && this.forumIds().length === 0,
   );
   public readonly limit = computed(() => this.search().limit || DEFAULT_LIMIT);
   public readonly forumName = computed(() => {
      const names = new Map(this.forums().map((forum) => [forum.disqusID, forum.name]));
      return (forumId: string) => names.get(forumId) || forumId;
   });

   public readonly visible = computed(() =>
      this.showAll() ? this.comments() : this.comments().slice(0, PREVIEW),
   );
   public readonly hidden = computed(() => this.comments().length - this.visible().length);
   /** The stream stopped at the limit, so there may be more in the search page. */
   public readonly capped = computed(() => this.state() === 'done' && this.comments().length >= this.limit());
   /** Opens the same search in the search page: the textbox for a simple query, the summary and modal otherwise. */
   public readonly searchPageParams = computed(() => {
      if (this.kind() === 'regorings') return null;
      const context = CommentSearchContext.fromQuery(
         this.query(),
         this.userIds(),
         this.forumIds(),
         this.limit(),
      );
      if (!context.validForSearch) return null;
      return { s: context.toBase64() };
   });
   /** Texts to mark in the comments: the ones they contain, not the excluded ones. */
   public readonly highlights = computed(() => positiveTexts(this.query()));

   private readonly context = computed<CommentSearchContextData>(() => ({
      q: this.query(),
      t: [],
      op: 'AND',
      u: this.userIds(),
      f: this.forumIds(),
      l: this.limit(),
      o: 0,
   }));
   private subscription: Subscription | null = null;
   /** The context the stream was last started for; null before the first start. */
   private started: CommentSearchContextData | null = null;

   constructor() {
      effect(() => {
         const context = this.context();
         const open = this.open();
         untracked(() => {
            if (!open && !this.started) return;
            if (context === this.started) return;
            this.run(context, false);
         });
      });
      inject(DestroyRef).onDestroy(() => this.subscription?.unsubscribe());
   }

   public retry(): void {
      this.run(this.context(), false);
   }

   /** Closes the stream, so the server stops searching; what arrived so far stays. */
   public stop(): void {
      if (this.state() !== 'streaming') return;
      this.subscription?.unsubscribe();
      this.subscription = null;
      this.state.set('cancelled');
   }

   /** Continues a stopped search after the last comment that arrived, up to the block's limit. */
   public resume(): void {
      this.run(this.context(), true);
   }

   private run(context: CommentSearchContextData, resume: boolean): void {
      this.subscription?.unsubscribe();
      this.started = context;
      const last = resume ? this.comments().at(-1) : undefined;
      if (!last) {
         this.comments.set([]);
         this.showAll.set(false);
      }
      const remaining = context.l - (last ? this.comments().length : 0);
      if (remaining <= 0) {
         this.state.set('done');
         return;
      }
      this.rejection.set(null);
      this.state.set('streaming');
      const before = last ? buildBeforeCursor(last.commentBody.time, last.commentBody.disqusId) : undefined;
      const regorings = this.kind() === 'regorings';
      const request = { ...context, l: remaining };
      this.subscription = (
         regorings
            ? this.commentData.searchRegoringsEventStream(request, before)
            : this.commentData.searchCommentsV2EventStream(request, before)
      ).subscribe({
         next: (comment) => {
            const list = this.comments();
            // The stream may close with the limit reached; anything past it is not shown.
            if (list.length < context.l) this.comments.set([...list, comment]);
         },
         error: () => {
            this.state.set('error');
            if (this.comments().length === 0) {
               void this.commentData
                  .searchCommentsV2FailureReason(context, regorings ? REGORING_SEARCH : undefined)
                  .then((reason) => {
                     if (this.state() === 'error' && context === this.context()) this.rejection.set(reason);
                  });
            }
         },
         complete: () => this.state.set('done'),
      });
   }
}
