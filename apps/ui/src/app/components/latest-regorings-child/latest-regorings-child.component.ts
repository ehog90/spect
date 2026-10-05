import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IComment } from '@app/interfaces';
import { CommentDataService } from '@services/data/comment-data.service';
import { EssentialDataService } from '@services/data/essential-data.service';
import { LiveDataService } from '@services/live-data.service';
import { appendUniqueComment, prependUniqueComment } from '@helpers/comment.helper';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { createMonitorSignal, monitorSignal } from 'rxjs-stream-monitor';
import { CommentsWithPaginationComponent } from '../comments-with-pagination/comments-with-pagination.component';
import { UiButtonComponent } from '../ui/button/ui-button.component';

@UntilDestroy()
@Component({
   selector: 'regor-latest-regorings-child',
   template: `
      <div class="lrc-toolbar">
         <regor-ui-button
            [icon]="['fas', 'arrows-rotate']"
            [disabled]="streamMonitor().isActive"
            (click)="resetAndUpdate()"
         >
            <span class="lrc-refresh-label">Frissítés</span>
         </regor-ui-button>
      </div>
      @if (latestRegorings !== null && latestRegorings.length === 0 && !streamMonitor().isActive) {
         <h5 class="text-primary">Nincs mentett komment. {{ latestRegorings }}</h5>
      }
      <regor-comments-with-pagination
         [limit]="limit"
         [offset]="offset"
         [comments]="latestRegorings"
         [streamMonitor]="streamMonitor"
         [hasMoreResults]="hasMoreResults"
         [highlights]="regorHighlights"
         (nextPage)="incrementOffset(); getRegorings()"
      />
   `,
   styleUrls: ['./latest-regorings-child.component.scss'],
   imports: [CommentsWithPaginationComponent, UiButtonComponent],
})
export class LatestRegoringsChildComponent implements OnInit, OnDestroy {
   private essentialDataService = inject(EssentialDataService);
   private commentDataService = inject(CommentDataService);
   private liveDataService = inject(LiveDataService);
   private activatedRoute = inject(ActivatedRoute);

   // #region Properties (7)

   public forumId: string | null = null;
   public hasMoreResults = false;
   public latestRegorings: IComment[] | null = null;
   public limit = 100;
   public offset = 0;
   // TODO: Create a backend service for this.
   public regorHighlights: string[] | null = [];
   public streamMonitor = createMonitorSignal();

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (7)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (5)

   public getRegorings() {
      if (!this.forumId) {
         return;
      }
      let count = 0;
      return this.commentDataService
         .getLastRegoringsStream(this.forumId, this.limit, this.offset)
         .pipe(monitorSignal(this.streamMonitor))
         .subscribe({
            next: (regoring) => {
               if (this.latestRegorings == null) {
                  this.latestRegorings = [];
               }
               this.latestRegorings = appendUniqueComment(this.latestRegorings, regoring);
               count++;
            },
            complete: () => {
               this.hasMoreResults = count === this.limit;
            },
         });
   }

   public incrementOffset() {
      this.offset += this.limit;
   }

   public ngOnInit() {
      this.liveDataService.startLiveRegorings();
      this.liveDataService.regoringEvents
         .pipe(untilDestroyed(this))
         .subscribe((regoring) => this.addLiveRegoring(regoring));
      this.activatedRoute.params.subscribe((params) => {
         this.hasMoreResults = true;
         this.offset = 0;
         this.latestRegorings = null;
         this.forumId = params.forumId;
         this.essentialDataService
            .getRegorAllTokens()
            .pipe(monitorSignal(this.streamMonitor))
            .subscribe((regorAllTokens) => {
               this.regorHighlights = regorAllTokens.map((x) => x.token);
               this.getRegorings();
            });
      });
   }

   public ngOnDestroy(): void {
      this.liveDataService.stopLiveRegorings();
   }

   public resetAndUpdate() {
      this.latestRegorings = [];
      this.offset = 0;
      this.getRegorings();
   }

   // #endregion Public Methods (5)

   // #region Private Methods (1)

   private addLiveRegoring(regoring: IComment) {
      if (this.latestRegorings === null) {
         return;
      }
      if (this.forumId && this.forumId !== 'all' && regoring.forumId !== this.forumId) {
         return;
      }
      this.latestRegorings = prependUniqueComment(this.latestRegorings, regoring);
   }

   // #endregion Private Methods (1)
}
