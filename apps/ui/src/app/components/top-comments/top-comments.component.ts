import { Component, inject } from '@angular/core';
import { IComment } from '@app/interfaces';
import { SetMaxHours } from '@app/store/comment/comment.actions';
import { CommentState } from '@app/store/comment/comment.state';
import { Store } from '@ngxs/store';
import { CommentDataService } from '@services/data/comment-data.service';
import { createMonitor, monitor } from 'rxjs-stream-monitor';
import { RangeSelectorComponent } from '../range-selector/range-selector.component';
import { LoadingDecoratorComponent } from '../loading-decorator/loading-decorator.component';
import { CommentComponent } from '../comment/comment.component';

@Component({
   selector: 'regor-top-comments',
   template: `
      <h2 class="text-primary">Topkommentek</h2>
      <div class="row mb-4">
         <div class="col-12">
            <regor-range-selector
               [value]="maxHours()"
               (valueChange)="setMaxHours($event)"
               [min]="1"
               [max]="48"
               [textTemplateStable]="textTemplateStable"
               [textTemplateDirty]="textTemplateDirty"
               (rangeChanged)="loadTopComments()"
            ></regor-range-selector>

            <ng-template let-value #textTemplateStable>
               <span class="text-primary">
                  Legtöbbet upvote-olt kommentek az elmúlt <b>{{ value }}</b> órában
               </span>
            </ng-template>
            <ng-template let-dirtyValue #textTemplateDirty>
               <span class="text-secondary"
                  >Legtöbbet upvote-olt kommentek az elmúlt <b>{{ dirtyValue }}</b> órában</span
               >
            </ng-template>
         </div>
      </div>
      <div>
         <regor-loading-decorator [streamMonitor]="streamMonitor">
            @for (comment of comments; track comment) {
               <regor-comment [comment]="comment"></regor-comment>
            }
         </regor-loading-decorator>
      </div>
   `,
   styleUrls: ['./top-comments.component.scss'],
   standalone: true,
   imports: [RangeSelectorComponent, LoadingDecoratorComponent, CommentComponent],
})
export class TopCommentsComponent {
   private readonly commentDataService = inject(CommentDataService);
   private readonly store = inject(Store);

   // #region Properties (4)

   public comments: IComment[] = [];
   public limit = 100;
   public maxHours = this.store.selectSignal(CommentState.getMaxHours);
   public streamMonitor = createMonitor();

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (4)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (2)

   public loadTopComments() {
      this.commentDataService
         .getMostUpvotedComments(this.maxHours(), this.limit)
         .pipe(monitor(this.streamMonitor))
         .subscribe((comments) => (this.comments = comments));
   }

   public setMaxHours(hours: number) {
      this.store.dispatch(new SetMaxHours(hours));
   }

   // #endregion Public Methods (2)
}
