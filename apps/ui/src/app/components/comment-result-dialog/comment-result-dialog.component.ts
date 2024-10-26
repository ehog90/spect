import { Component, inject } from '@angular/core';
import { IComment } from '@app/interfaces';
import { CommentDataService } from '@services/data/comment-data.service';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { createMonitor, monitor } from 'rxjs-stream-monitor';
import { UserHeaderComponent } from '../files/user-header/user-header.component';
import { LoadingDecoratorComponent } from '../loading-decorator/loading-decorator.component';
import { CommentComponent } from '../comment/comment.component';
import { DatePipe } from '@angular/common';

export type CommentsSource = 'USER' | 'LABEL';

@Component({
   selector: 'regor-comment-result-dialog',
   template: `
      @if (userId) {
         <regor-user-header [userId]="userId"></regor-user-header>
      }

      @if (time) {
         <h5 class="modal-title mb-2 mb-md-4 mt-2 mt-md-4">
            Kommentek az adott órában: {{ time | date: 'yyyy-MM-dd HH' }}h
         </h5>
      }
      @if (!time) {
         <h5 class="modal-title mb-2 mb-md-4">Kommentek az adott órában</h5>
      }
      <regor-loading-decorator [streamMonitor]="streamMonitor">
         @if (comments?.length === 0) {
            <div class="text-primary">Nem található komment.</div>
         }
         @for (comment of comments; track comment) {
            <regor-comment [comment]="comment"></regor-comment>
         }
      </regor-loading-decorator>
   `,
   styleUrls: ['./comment-result-dialog.component.scss'],
   standalone: true,
   imports: [UserHeaderComponent, LoadingDecoratorComponent, CommentComponent, DatePipe],
})
export class CommentResultDialogComponent {
   bsModalRef = inject(BsModalRef);
   private commentDataService = inject(CommentDataService);

   // #region Properties (4)

   public comments: IComment[];
   public streamMonitor = createMonitor();
   public time: number;
   public userId: string | null = null;

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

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
      backendSource.pipe(monitor(this.streamMonitor)).subscribe((comments) => {
         this.comments = comments;
      });
   }
   // #endregion Public Methods (1)
}
