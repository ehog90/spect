import { Component, OnInit, output, input } from '@angular/core';
import { IComment } from '@app/interfaces';
import { regoringArrivalAnimation } from '@constants/animations';
import { CommentComponent } from '../comment/comment.component';
import { LoadingDecoratorComponent } from '../loading-decorator/loading-decorator.component';
import { createMonitorSignal } from '@rx/stream-monitor';
@Component({
   selector: 'regor-comments-with-pagination',
   template: `
      @for (comment of comments(); track comment.commentBody.disqusId) {
         <regor-comment @regoringArrival [comment]="comment" [highlights]="highlights()" />
      }

      <regor-loading-decorator [streamMonitor]="streamMonitor()()" />
      @if (!streamMonitor()().isActive && comments() !== null && comments().length > 0) {
         <div class="card text-white bg-dark mb-4">
            <div class="card-header text-center">
               @if (!hasMoreResults()) {
                  <h5 class="text-primary">Ennyi volt.</h5>
               }
               @if (hasMoreResults()) {
                  <button class="btn btn-lg btn-primary" (click)="nextPage.emit(true)">
                     Még többet akarok!
                  </button>
               }
            </div>
         </div>
      }
   `,
   styleUrls: ['./comments-with-pagination.component.scss'],
   animations: [regoringArrivalAnimation],
   imports: [CommentComponent, LoadingDecoratorComponent],
})
export class CommentsWithPaginationComponent implements OnInit {
   // #region Properties (7)

   public readonly comments = input<IComment[]>([]);
   public readonly hasMoreResults = input(false);
   public readonly highlights = input<string[] | null>(undefined);
   public readonly limit = input(0);
   // #endregion Public Methods (1)
   public nextPage = output<boolean>();
   public readonly offset = input(0);
   public readonly streamMonitor = input(createMonitorSignal());

   // #endregion Properties (7)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit() {}

   // #endregion Public Methods (1)
}
