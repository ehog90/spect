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

const PAGE_SIZE = 30;

@UntilDestroy()
@Component({
   selector: 'regor-last-by-user',
   template: `
      <regor-user-header [userId]="userId()" />
      <section class="lbu-section">
         <h3 class="lbu-section-title">
            <fa-icon [icon]="['fas', 'history']" />
            Legutóbbi kommentek
            <span class="lbu-loaded" aria-live="polite">{{ comments().length }}</span>
         </h3>
      </section>
      <div class="lbu-list">
         @for (comment of comments(); track comment.commentBody.disqusId) {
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
               <p class="lbu-empty-title">A felhasználónak nincsenek kommentjei</p>
            </div>
         } @else {
            <p class="lbu-end">Ez volt az összes komment</p>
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
   public readonly skeletonRows = [0, 1, 2];
   public readonly streamMonitor = createMonitorSignal();
   public readonly userId = input<string>(undefined);

   /** True once the stream delivered fewer comments than a page, i.e. the history is fully loaded. */
   public readonly exhausted = signal(false);

   private readonly sentinel = viewChild<ElementRef<HTMLElement>>('sentinel');
   private readonly cursor = computed(() => this.comments().at(-1)?.before);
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
   public loadMore() {
      const userId = this.userId();
      if (!userId || this.exhausted() || this.streamMonitor().isActive) {
         return;
      }
      let received = 0;
      this.querySubscription = this.commentDataService
         .getLastCommentsByUserEventStream(userId, this.cursor())
         .pipe(take(PAGE_SIZE), monitorSignal(this.streamMonitor), untilDestroyed(this))
         .subscribe({
            next: (comment) => {
               received++;
               this.comments.update((comments) => [...comments, comment]);
            },
            // The monitor keeps the error for the retry button.
            error: () => undefined,
            complete: () => this.exhausted.set(received < PAGE_SIZE),
         });
   }

   private reset() {
      this.querySubscription?.unsubscribe();
      this.streamMonitor.reset();
      this.comments.set([]);
      this.exhausted.set(false);
   }
}
