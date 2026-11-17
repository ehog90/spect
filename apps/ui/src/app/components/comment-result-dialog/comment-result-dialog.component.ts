import { Component, inject } from '@angular/core';
import { Comment } from '@app/types/comment.type';
import { CommentDataService } from '@services/data/comment-data.service';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { UserHeaderComponent } from '../cadre-sheets/user-header/user-header.component';
import { CommentComponent } from '../comment/comment.component';
import { DatePipe } from '@angular/common';

export type CommentsSource = 'USER' | 'LABEL';

@Component({
   selector: 'regor-comment-result-dialog',
   template: `
      @if (userId) {
         <regor-user-header [userId]="userId" />
      }

      @if (time) {
         <h5 class="modal-title mb-2 md:mb-6 mt-2 md:mt-6">
            Kommentek az adott órában: {{ time | date: 'yyyy-MM-dd HH' }}h
         </h5>
      }
      @if (!time) {
         <h5 class="modal-title mb-2 md:mb-6">Kommentek az adott órában</h5>
      }
      @if (streamMonitor().isActive) {
         <div class="shimmer" aria-hidden="true"></div>
      } @else if (streamMonitor().error) {
         <div class="text-primary">Nem sikerült betölteni a kommenteket.</div>
      } @else {
         @if (comments?.length === 0) {
            <div class="text-primary">Nem található komment.</div>
         }
         @for (comment of comments; track comment) {
            <regor-comment [comment]="comment" />
         }
      }
   `,
   styleUrls: ['./comment-result-dialog.component.scss'],
   imports: [UserHeaderComponent, CommentComponent, DatePipe],
})
export class CommentResultDialogComponent {
   private commentDataService = inject(CommentDataService);

   // #region Properties (4)

   public comments: Comment[];
   public streamMonitor = createMonitorSignal();
   public time: number;
   public userId: string | null = null;

   // #endregion Properties (4)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public displayComments(userIdOrLabel: string, time: number, source: CommentsSource, forumId?: string) {
      this.time = time;
      this.userId = source === 'USER' ? userIdOrLabel : null;
      const backendSource =
         source === 'USER'
            ? this.commentDataService.getCommentsForUserAndHour(userIdOrLabel, time, forumId)
            : this.commentDataService.getCommentsForLabelUsersAndHour(userIdOrLabel, time, forumId);
      backendSource.pipe(monitorSignal(this.streamMonitor)).subscribe({
         next: (comments) => (this.comments = comments),
         // The failure is already toasted and tracked by the monitor, which drives the error state.
         error: () => undefined,
      });
   }
   // #endregion Public Methods (1)
}
