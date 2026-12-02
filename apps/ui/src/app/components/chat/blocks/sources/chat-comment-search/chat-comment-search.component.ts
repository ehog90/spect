import {
   ChangeDetectionStrategy,
   Component,
   DestroyRef,
   computed,
   effect,
   inject,
   input,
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
import { ChatBlockBase } from '../../../shared/chat-block/chat-block-base';
import { ChatBlockComponent } from '../../../shared/chat-block/chat-block.component';
import {
   ChatBlockCompactDirective,
   ChatBlockFullDirective,
} from '../../../shared/chat-block/chat-block-views.directive';
import { CompactCommentComponent } from '../../../../common/compact-comment/compact-comment.component';
import { ForumGlyphComponent } from '../../../../forum-glyph/forum-glyph.component';
import { CommentQueryViewComponent } from '../../../../search/comment-query-view/comment-query-view.component';
import { UserBadgeComponent } from '../../../../user-badge/user-badge.component';

/** Comments shown before "még N"; the stream still loads up to the block's limit. */
const PREVIEW = 5;
/** Used when the block names no limit. */
const DEFAULT_LIMIT = 20;
const SKELETONS = [0, 1, 2];
/** Hits listed in the condensed view. */
const COMPACT = 3;

export type ChatSearchKind = 'comments' | 'regorings';

/** `idle`: folded since the start (or a restored answer not loaded yet), nothing fetched yet. `cancelled`: the user stopped the stream; it can be continued from the last comment. */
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
      ChatBlockComponent,
      ChatBlockFullDirective,
      ChatBlockCompactDirective,
   ],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatCommentSearchComponent extends ChatBlockBase<ChatCommentSearch> {
   private readonly commentData = inject(CommentDataService);
   private readonly forums = toSignal(inject(EssentialDataService).getWatchedForums(), { initialValue: [] });

   /** Regorings have the same block but no search page. */
   public readonly kind = input<ChatSearchKind>('comments');
   public readonly compactCount = COMPACT;

   public readonly state = signal<SearchState>('idle');
   public readonly comments = signal<Comment[]>([]);
   public readonly showAll = signal(false);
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

   public readonly query = computed(() => this.block().query ?? null);
   public readonly userIds = computed(() => this.block().userIds ?? []);
   public readonly forumIds = computed(() => this.block().forumIds ?? []);
   /** No criteria at all: the newest comments of all forums. */
   public readonly unfiltered = computed(
      () => !this.query() && this.userIds().length === 0 && this.forumIds().length === 0,
   );
   public readonly limit = computed(() => this.block().limit || DEFAULT_LIMIT);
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
   /** The refresh it was started for: "Frissítés" runs the search again. */
   private startedTick = 0;

   constructor() {
      super();
      // A folded block keeps a running stream going; one folded from the start, or a restored answer's, waits.
      effect(() => {
         const context = this.context();
         const enabled = this.enabled();
         const tick = this.ctx().refreshTick();
         untracked(() => {
            if (!enabled) return;
            if (context === this.started && tick === this.startedTick) return;
            this.startedTick = tick;
            this.run(context, false);
         });
      });
      inject(DestroyRef).onDestroy(() => this.subscription?.unsubscribe());
   }

   /** How a comment starts, as plain text on one line. */
   public snippet(comment: Comment): string {
      const raw = comment.commentBody.message?.raw ?? '';
      return raw
         .replace(/<[^>]*>/g, ' ')
         .replace(/\s+/g, ' ')
         .trim();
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
