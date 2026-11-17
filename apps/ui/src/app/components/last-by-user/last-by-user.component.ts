import {
   Component,
   ElementRef,
   computed,
   effect,
   inject,
   input,
   signal,
   untracked,
   viewChild,
} from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { Comment } from '@app/types/comment.type';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { CommentDataService } from '@services/data/comment-data.service';
import { ViewportObserverService } from '@services/viewport-observer.service';
import { Subscription } from 'rxjs';
import { take } from 'rxjs/operators';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { UserHeaderComponent } from '../cadre-sheets/user-header/user-header.component';
import { CommentComponent } from '../comment/comment.component';
import { buildBeforeCursor } from '@app/utils/comment-cursor';
import { commentSearchText, normalizeSearchText } from '@helpers/chronology.helper';

const PAGE_SIZE = 30;
const DEFAULT_DAYS = 7;
// The backend clamps `days` to 1-30; a page that comes back empty is retried once with the widest window.
const MAX_DAYS = 30;

@UntilDestroy()
@Component({
   selector: 'regor-last-by-user',
   template: `
      <regor-user-header [userId]="userId()" />
      <section class="lbu-section">
         <h3 class="lbu-section-title">
            <fa-icon [icon]="['fas', 'history']" />
            Legutóbbi kommentek
            <span class="lbu-loaded" aria-live="polite">{{
               filtering() ? filteredComments().length + ' / ' + comments().length : comments().length
            }}</span>
         </h3>
         <label class="lbu-filter" [class.lbu-filter-disabled]="!comments().length">
            <fa-icon class="lbu-filter-icon" [icon]="['fas', 'filter']" />
            <input
               type="search"
               class="lbu-filter-input"
               placeholder="Szűrés a kommentek között"
               aria-label="Szűrés a kommentek között"
               enterkeyhint="search"
               autocomplete="off"
               autocapitalize="off"
               spellcheck="false"
               [disabled]="!comments().length"
               [value]="filterText()"
               (input)="filterText.set($any($event.target).value)"
               (keydown.escape)="clearFilter()"
            />
            @if (filtering()) {
               <button
                  type="button"
                  class="lbu-filter-clear"
                  aria-label="Szűrő törlése"
                  (click)="clearFilter()"
               >
                  <fa-icon [icon]="['fas', 'xmark']" />
               </button>
            }
         </label>
      </section>
      <div class="lbu-list">
         @for (comment of filteredComments(); track comment.commentBody.disqusId) {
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
            <div class="lbu-empty" [class.lbu-empty--inline]="comments().length">
               <fa-icon class="lbu-empty-icon" [icon]="['fas', 'triangle-exclamation']" />
               <p class="lbu-empty-title">Nem sikerült betölteni a kommenteket</p>
               <button type="button" class="lbu-empty-action" (click)="loadMore()">Újrapróbálás</button>
            </div>
         } @else if (!exhausted()) {
            <div #sentinel class="lbu-sentinel" aria-hidden="true"></div>
         } @else if (!comments().length) {
            <div class="lbu-empty">
               <fa-icon class="lbu-empty-icon" [icon]="['fas', 'comments']" />
               <p class="lbu-empty-title">Nincs komment az elmúlt {{ maxDays }} napban</p>
            </div>
         } @else if (filtering() && !filteredComments().length) {
            <div class="lbu-empty">
               <fa-icon class="lbu-empty-icon" [icon]="['fas', 'filter']" />
               <p class="lbu-empty-title">Egy komment sem felel meg a szűrőnek</p>
               <button type="button" class="lbu-empty-action" (click)="clearFilter()">Szűrő törlése</button>
            </div>
         } @else {
            <p class="lbu-end">Ez volt az összes komment az elmúlt {{ maxDays }} napból</p>
         }
      </div>
   `,
   styleUrls: ['./last-by-user.component.scss'],
   imports: [UserHeaderComponent, CommentComponent, FaIconComponent],
})
export class LastByUserComponent {
   private readonly commentDataService = inject(CommentDataService);
   private readonly viewportObserver = inject(ViewportObserverService);

   public readonly comments = signal<Comment[]>([]);

   // Quick filter over the loaded comments (author and text, ignoring case and accents). While it hides rows the
   // sentinel stays in view, so further pages keep loading until something matches or the list ends.
   public readonly filterText = signal('');
   public readonly filtering = computed(() => this.filterText().trim().length > 0);
   private readonly normalizedFilter = computed(() => normalizeSearchText(this.filterText().trim()));
   private readonly haystacks = new WeakMap<Comment, string>();
   public readonly filteredComments = computed(() => {
      const comments = this.comments();
      const query = this.normalizedFilter();
      return query ? comments.filter((comment) => this.haystack(comment).includes(query)) : comments;
   });
   public readonly skeletonRows = [0, 1, 2];
   public readonly streamMonitor = createMonitorSignal();
   public readonly userId = input<string>(undefined);

   public readonly maxDays = MAX_DAYS;

   /** True once a request with the widest window returned nothing. */
   public readonly exhausted = signal(false);

   private readonly sentinel = viewChild<ElementRef<HTMLElement>>('sentinel');
   /** Cursor of the oldest loaded comment; the next page continues after it. */
   private readonly cursor = computed(() => {
      const last = this.comments().at(-1);
      return last ? buildBeforeCursor(last.commentBody.time, last.commentBody.disqusId) : undefined;
   });
   private querySubscription?: Subscription;

   constructor() {
      effect(() => {
         this.userId();
         untracked(() => this.reset());
      });

      // The sentinel is only in the DOM while idle, so every finished page registers a fresh observation.
      effect((onCleanup) => {
         const sentinel = this.sentinel()?.nativeElement;
         if (sentinel) {
            onCleanup(
               this.viewportObserver.whenNearViewport(sentinel, () => this.loadMore()) ?? (() => undefined),
            );
         }
      });
   }

   /** Loads the next page; the stream is closed as soon as the page is full. */
   public loadMore(days = DEFAULT_DAYS) {
      const userId = this.userId();
      if (!userId || this.exhausted() || this.streamMonitor().isActive) {
         return;
      }
      let received = 0;
      this.querySubscription = this.commentDataService
         .getLastCommentsByUserEventStream(userId, days, this.cursor())
         .pipe(take(PAGE_SIZE), monitorSignal(this.streamMonitor), untilDestroyed(this))
         .subscribe({
            next: (comment) => {
               received++;
               this.comments.update((comments) => [...comments, comment]);
            },
            // The monitor keeps the error for the retry button.
            error: () => undefined,
            complete: () => {
               if (received > 0) {
                  return;
               }
               // Nothing in the default window before the cursor: try the widest one before giving up.
               if (days < MAX_DAYS) {
                  this.loadMore(MAX_DAYS);
               } else {
                  this.exhausted.set(true);
               }
            },
         });
   }

   public clearFilter() {
      this.filterText.set('');
   }

   private haystack(comment: Comment): string {
      let text = this.haystacks.get(comment);
      if (text === undefined) {
         text = commentSearchText(comment);
         this.haystacks.set(comment, text);
      }
      return text;
   }

   private reset() {
      this.querySubscription?.unsubscribe();
      this.streamMonitor.reset();
      this.comments.set([]);
      this.filterText.set('');
      this.exhausted.set(false);
   }
}
