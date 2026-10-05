import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, signal } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { CommentDataService } from '@services/data/comment-data.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';

import { IComment, IVote } from '../../../interfaces';
import { CommentComponent } from '../../comment/comment.component';
import { ForumGlyphComponent } from '../../forum-glyph/forum-glyph.component';
import { UserBadgeComponent } from '../../user-badge/user-badge.component';

type VoteCommentState = 'loading' | 'found' | 'missing';

@Component({
   selector: 'regor-vote-event',
   template: `
      <div class="vote-event" [class.vote-down]="vote().vote === -1">
         <span class="vote-event-icon">
            <fa-icon [icon]="['fas', vote().vote === -1 ? 'thumbs-down' : 'thumbs-up']" />
         </span>
         @if (vote().voterUserId) {
            <regor-user-badge [userId]="vote().voterUserId" [removeEnabled]="false" />
         }
         <span class="vote-event-label">
            {{ vote().vote === -1 ? 'leértékelte' : 'felértékelte' }}
         </span>
      </div>

      @switch (commentState()) {
         @case ('found') {
            @if (comment(); as resolvedComment) {
               <regor-comment [comment]="resolvedComment" />
            }
         }
         @case ('loading') {
            <div class="vote-event-loading">
               <fa-icon [icon]="['fas', 'spinner']" animation="spin" />
               <span>Komment betöltése…</span>
            </div>
         }
         @case ('missing') {
            <div class="vote-event-missing">
               <span class="vote-event-missing-glyph">
                  <regor-forum-glyph [forumId]="vote().forumId" />
               </span>
               <fa-icon [icon]="['fas', 'comment-slash']" class="vote-event-missing-icon" />
               <div class="vote-event-missing-text">
                  <strong>A komment nincs mentve.</strong>
                  <small>Az értékelés egy törölt vagy nem archivált kommentre érkezett.</small>
               </div>
            </div>
         }
      }
   `,
   styleUrls: ['./vote-event.component.scss'],
   changeDetection: ChangeDetectionStrategy.OnPush,
   imports: [CommentComponent, UserBadgeComponent, ForumGlyphComponent, FaIconComponent],
})
export class VoteEventComponent implements OnInit {
   private readonly commentDataService = inject(CommentDataService);
   private readonly destroyRef = inject(DestroyRef);

   public readonly vote = input.required<IVote>();

   public readonly comment = signal<IComment | null>(null);
   public readonly commentState = signal<VoteCommentState>('loading');

   public ngOnInit(): void {
      this.commentDataService
         .getCommentById(this.vote().commentId)
         .pipe(
            takeUntilDestroyed(this.destroyRef),
            catchError(() => of(null)),
         )
         .subscribe((comment) => {
            // A missing comment resolves to an empty payload ({}), not an error.
            const resolved = comment && comment.commentBody ? comment : null;
            this.comment.set(resolved);
            this.commentState.set(resolved ? 'found' : 'missing');
         });
   }
}
