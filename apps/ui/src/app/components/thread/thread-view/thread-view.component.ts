import { Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IChronologyView } from '@app/interfaces';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { ThreadDataService } from '@services/data/thread-data.service';
import { Subscription } from 'rxjs';
import { createMonitor, monitor } from 'rxjs-stream-monitor';
import { map } from 'rxjs/operators';
import { ForumGlyphComponent } from '../../forum-glyph/forum-glyph.component';
import { LoadingDecoratorComponent } from '../../loading-decorator/loading-decorator.component';
import { CommentComponent } from '../../comment/comment.component';
import { NgTemplateOutlet } from '@angular/common';
@Component({
   selector: 'regor-thread-view',
   templateUrl: './thread-view.component.html',
   styleUrls: ['./thread-view.component.scss'],
   standalone: true,
   imports: [ForumGlyphComponent, LoadingDecoratorComponent, CommentComponent, NgTemplateOutlet],
})
@UntilDestroy()
export class ThreadViewComponent implements OnInit {
   private activatedRoute = inject(ActivatedRoute);
   private threadDataService = inject(ThreadDataService);

   // #region Properties (3)

   public chronologyQuery: Subscription;
   public currentChronology: IChronologyView | null;
   public streamMonitor = createMonitor();
   public threadId: string;

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (3)

   public cleanChronology() {
      this.currentChronology = null;
   }

   public ngOnInit() {
      this.activatedRoute.queryParams
         .pipe(
            map((qp) => qp.threadId),
            untilDestroyed(this),
         )
         .subscribe((threadId) => {
            if (threadId) {
               this.threadId = threadId;
               this.showThreadChronology(threadId);
            } else {
               this.cleanChronology();
            }
         });
   }

   public showThreadChronology(threadId: string) {
      this.chronologyQuery?.unsubscribe();
      this.chronologyQuery = this.threadDataService
         .getThreadCronology(threadId)
         .pipe(monitor(this.streamMonitor))
         .subscribe((c) => (this.currentChronology = c));
   }

   // #endregion Public Methods (3)
}
