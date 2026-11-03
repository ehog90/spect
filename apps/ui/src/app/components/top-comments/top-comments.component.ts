import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { IComment } from '@app/interfaces';
import { SetMaxHours } from '@app/store/comment/comment.actions';
import { CommentState } from '@app/store/comment/comment.state';
import { Store } from '@ngxs/store';
import { CommentDataService } from '@services/data/comment-data.service';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { RangeSelectorComponent } from '../range-selector/range-selector.component';
import { LoadingDecoratorComponent } from '../loading-decorator/loading-decorator.component';
import { CommentComponent } from '../comment/comment.component';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';

@Component({
   selector: 'regor-top-comments',
   template: `
      <h2 class="tc-title">Topkommentek</h2>
      <section class="tc-section">
         <h5 class="tc-section-title"><fa-icon icon="trophy" />Időablak</h5>
         <regor-range-selector
            [value]="maxHours()"
            (valueChange)="setMaxHours($event)"
            [min]="1"
            [max]="48"
            [textTemplateStable]="textTemplateStable"
            [textTemplateDirty]="textTemplateDirty"
            (rangeChanged)="loadTopComments()"
         />
         <ng-template let-value #textTemplateStable>
            <span class="tc-range-label">
               Legtöbbet upvote-olt kommentek az elmúlt <b>{{ value }}</b> órában
            </span>
         </ng-template>
         <ng-template let-dirtyValue #textTemplateDirty>
            <span class="tc-range-label tc-range-label-dirty"
               >Legtöbbet upvote-olt kommentek az elmúlt <b>{{ dirtyValue }}</b> órában</span
            >
         </ng-template>
      </section>
      <div class="tc-results">
         <regor-loading-decorator [streamMonitor]="streamMonitor()">
            @for (comment of comments; track comment) {
               <regor-comment [comment]="comment" />
            }
         </regor-loading-decorator>
      </div>
   `,
   styleUrls: ['./top-comments.component.scss'],
   changeDetection: ChangeDetectionStrategy.Eager,
   imports: [RangeSelectorComponent, LoadingDecoratorComponent, CommentComponent, FaIconComponent],
})
export class TopCommentsComponent {
   private readonly commentDataService = inject(CommentDataService);
   private readonly store = inject(Store);

   // #region Properties (4)

   public comments: IComment[] = [];
   public limit = 100;
   public maxHours = this.store.selectSignal(CommentState.getMaxHours);
   public streamMonitor = createMonitorSignal();

   // #endregion Properties (4)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (2)

   public loadTopComments() {
      this.commentDataService
         .getMostUpvotedComments(this.maxHours(), this.limit)
         .pipe(monitorSignal(this.streamMonitor))
         .subscribe((comments) => (this.comments = comments));
   }

   public setMaxHours(hours: number) {
      this.store.dispatch(new SetMaxHours(hours));
   }

   // #endregion Public Methods (2)
}
