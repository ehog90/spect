import {
   ChangeDetectionStrategy,
   Component,
   DestroyRef,
   computed,
   effect,
   inject,
   input,
   output,
   signal,
   untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { ChatCommentSearch } from '@app/types/chat.type';
import type { Comment } from '@app/types/comment.type';
import { CommentSearchContext, type CommentSearchContextData } from '@app/entities/comment-search-context';
import { CommentDataService } from '@services/data/comment-data.service';
import { EssentialDataService } from '@services/data/essential-data.service';
import type { Subscription } from 'rxjs';
import { CompactCommentComponent } from '../common/compact-comment/compact-comment.component';
import { ForumGlyphComponent } from '../forum-glyph/forum-glyph.component';
import { UserBadgeComponent } from '../user-badge/user-badge.component';

/** Comments shown before "még N"; the stream still loads up to the block's limit. */
const PREVIEW = 5;
/** Used when the block names no limit. */
const DEFAULT_LIMIT = 20;
const SKELETONS = [0, 1, 2];

type SearchState = 'streaming' | 'done' | 'error';

/** The endpoint matches regular expressions; the chat's keywords are plain text. */
function escapeRegExp(value: string): string {
   return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * A `commentSearches` block: the query it runs (keywords with their operator, authors, forums, limit) on top, and the
 * matching comments streamed from `GET /api/comments/search-v2-sse/{contains}`, stacked as the chronology's cards.
 */
@Component({
   selector: 'regor-chat-comment-search',
   templateUrl: './chat-comment-search.component.html',
   styleUrl: './chat-comment-search.component.scss',
   imports: [RouterLink, FaIconComponent, CompactCommentComponent, ForumGlyphComponent, UserBadgeComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatCommentSearchComponent {
   private readonly commentData = inject(CommentDataService);
   private readonly forums = toSignal(inject(EssentialDataService).getWatchedForums(), { initialValue: [] });

   public readonly search = input.required<ChatCommentSearch>();
   /** A user badge was clicked: open that user's cadre sheet. */
   public readonly userOpened = output<string>();

   public readonly state = signal<SearchState>('streaming');
   public readonly comments = signal<Comment[]>([]);
   public readonly showAll = signal(false);
   public readonly skeletons = SKELETONS;

   public readonly texts = computed(() => this.search().texts?.filter((text) => text.trim()) ?? []);
   public readonly userIds = computed(() => this.search().userIds ?? []);
   public readonly forumIds = computed(() => this.search().forumIds ?? []);
   public readonly limit = computed(() => this.search().limit || DEFAULT_LIMIT);
   public readonly operatorLabel = computed(() => (this.search().contains === 'OR' ? 'vagy' : 'és'));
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
   /** The search page needs keywords or authors; a forum-only search cannot be opened there. */
   public readonly searchPageParams = computed(() => {
      if (this.texts().length === 0 && this.userIds().length === 0) return null;
      return { s: new CommentSearchContext(this.context()).toBase64() };
   });
   /** Keywords to mark in the comments, as typed (the escaped forms are only for the query). */
   public readonly highlights = computed(() => this.texts());

   private readonly context = computed<CommentSearchContextData>(() => ({
      t: this.texts().map(escapeRegExp),
      u: this.userIds(),
      f: this.forumIds(),
      l: this.limit(),
      op: this.search().contains === 'OR' ? 'OR' : 'AND',
      o: 0,
   }));
   private subscription: Subscription | null = null;

   constructor() {
      effect(() => {
         const context = this.context();
         untracked(() => this.run(context));
      });
      inject(DestroyRef).onDestroy(() => this.subscription?.unsubscribe());
   }

   public retry(): void {
      this.run(this.context());
   }

   private run(context: CommentSearchContextData): void {
      this.subscription?.unsubscribe();
      this.comments.set([]);
      this.showAll.set(false);
      this.state.set('streaming');
      this.subscription = this.commentData.searchCommentsV2EventStream(context).subscribe({
         next: (comment) => {
            const list = this.comments();
            // The stream may close with the limit reached; anything past it is not shown.
            if (list.length < context.l) this.comments.set([...list, comment]);
         },
         error: () => this.state.set('error'),
         complete: () => this.state.set('done'),
      });
   }
}
