import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { IComment } from '@app/interfaces';
import { createMonitor } from 'rxjs-stream-monitor/dist/stream-monitor';
import { CommentComponent } from '../comment/comment.component';
import { LoadingDecoratorComponent } from '../loading-decorator/loading-decorator.component';
@Component({
   selector: 'regor-comments-with-pagination',
   templateUrl: './comments-with-pagination.component.html',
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
   @Output() public nextPage = new EventEmitter();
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
