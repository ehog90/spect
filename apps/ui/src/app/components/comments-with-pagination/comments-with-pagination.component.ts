import { Component, Input, OnInit, output } from '@angular/core';
import { IComment } from '@app/interfaces';
import { createMonitor } from 'rxjs-stream-monitor/dist/stream-monitor';
import { CommentComponent } from '../comment/comment.component';
import { LoadingDecoratorComponent } from '../loading-decorator/loading-decorator.component';
@Component({
   selector: 'regor-comments-with-pagination',
   template: `
      @for (comment of comments; track comment) {
         <regor-comment [comment]="comment" [highlights]="highlights"></regor-comment>
      }

      <regor-loading-decorator [streamMonitor]="streamMonitor"></regor-loading-decorator>
      @if (!streamMonitor.isActive && comments !== null && comments.length > 0) {
         <div class="card text-white bg-dark mb-3">
            <div class="card-header text-center">
               @if (!hasMoreResults) {
                  <h5 class="text-primary">Ennyi volt.</h5>
               }
               @if (hasMoreResults) {
                  <button class="btn btn-lg btn-primary" (click)="nextPage.emit(true)">
                     Még többet akarok!
                  </button>
               }
            </div>
         </div>
      }
   `,
   styleUrls: ['./comments-with-pagination.component.scss'],
   standalone: true,
   imports: [CommentComponent, LoadingDecoratorComponent],
})
export class CommentsWithPaginationComponent implements OnInit {
   // #region Properties (7)

   @Input() public comments: IComment[] = [];
   @Input() public hasMoreResults = false;
   @Input() public highlights: string[] | null;
   @Input() public limit = 0;
   // #endregion Public Methods (1)
   public nextPage = output<boolean>();
   @Input() public offset = 0;
   @Input() public streamMonitor = createMonitor();

   // #endregion Properties (7)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit() {}

   // #endregion Public Methods (1)
}
