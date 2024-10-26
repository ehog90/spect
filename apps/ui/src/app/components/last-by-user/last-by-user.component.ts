import { Component, Input, inject } from '@angular/core';
import { IComment } from '@app/interfaces';
import { SetMaxComments } from '@app/store/comment/comment.actions';
import { CommentState } from '@app/store/comment/comment.state';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { Store } from '@ngxs/store';
import { CommentDataService } from '@services/data/comment-data.service';
import { Subscription } from 'rxjs';
import { createMonitor, monitor } from 'rxjs-stream-monitor';
import { UserHeaderComponent } from '../files/user-header/user-header.component';
import { RangeSelectorComponent } from '../range-selector/range-selector.component';
import { CommentComponent } from '../comment/comment.component';
import { LoadingDecoratorComponent } from '../loading-decorator/loading-decorator.component';

@UntilDestroy()
@Component({
   selector: 'regor-last-by-user',
   template: `
      <regor-user-header [userId]="userId"></regor-user-header>
      <div class="mb-3 mt-3">
         <regor-range-selector
            [value]="maxComments()"
            (valueChange)="setMaxComments($event)"
            [min]="100"
            [max]="1000"
            [step]="20"
            [textTemplateStable]="textTemplateStable"
            [textTemplateDirty]="textTemplateDirty"
            (rangeChanged)="loadComments()"
         ></regor-range-selector>
         <ng-template let-value #textTemplateStable>
            <span class="text-primary">
               A felhasználó utolsó <b>{{ value }}</b> kommentje
            </span>
         </ng-template>
         <ng-template let-dirtyValue #textTemplateDirty>
            <span class="text-secondary"
               >A felhasználó utolsó <b>{{ dirtyValue }}</b> kommentje</span
            >
         </ng-template>
      </div>
      @for (comment of comments; track comment) {
         <regor-comment [comment]="comment" [showBtnHistory]="false"></regor-comment>
      }
      <div class="mt-1 mt-md-2 mb-1 mb-md-2">
         <regor-loading-decorator [streamMonitor]="streamMonitor"></regor-loading-decorator>
      </div>
   `,
   styleUrls: ['./last-by-user.component.scss'],
   standalone: true,
   imports: [UserHeaderComponent, RangeSelectorComponent, CommentComponent, LoadingDecoratorComponent],
})
export class LastByUserComponent {
   private readonly commentDataService = inject(CommentDataService);
   private readonly store = inject(Store);

   // #region Properties (3)

   public comments: IComment[] = [];
   public streamMonitor = createMonitor();
   @Input()
   public userId: string;

   public maxComments = this.store.selectSignal(CommentState.getMaxComments);

   private querySubscription: Subscription;

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public loadComments() {
      this.comments = [];
      this.querySubscription?.unsubscribe();
      this.querySubscription = this.commentDataService
         .getLastCommentsByUserEventStream(this.userId, this.maxComments())
         .pipe(monitor(this.streamMonitor), untilDestroyed(this))
         .subscribe((c) => this.comments.push(c));
   }

   public setMaxComments(value: number) {
      this.store.dispatch(new SetMaxComments(value));
   }

   // #endregion Public Methods (1)
}
