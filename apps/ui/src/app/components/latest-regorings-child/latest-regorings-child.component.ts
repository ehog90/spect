import { Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IComment } from '@app/interfaces';
import { CommentDataService } from '@services/data/comment-data.service';
import { EssentialDataService } from '@services/data/essential-data.service';
import { createMonitor, monitor } from 'rxjs-stream-monitor';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { CommentsWithPaginationComponent } from '../comments-with-pagination/comments-with-pagination.component';

@Component({
   selector: 'regor-latest-regorings-child',
   template: `
      <div class="mt-3 mb-3">
         <button class="btn btn-sm btn-primary" (click)="resetAndUpdate()">
            <fa-icon [icon]="['fas', 'sync-alt']" class="me-1"></fa-icon> Frissítés
         </button>
      </div>
      @if (latestRegorings !== null && latestRegorings.length === 0 && !streamMonitor.isActive) {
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
      ></regor-comments-with-pagination>
   `,
   styleUrls: ['./latest-regorings-child.component.scss'],
   standalone: true,
   imports: [FaIconComponent, CommentsWithPaginationComponent],
})
export class LatestRegoringsChildComponent implements OnInit {
   private essentialDataService = inject(EssentialDataService);
   private commentDataService = inject(CommentDataService);
   private activatedRoute = inject(ActivatedRoute);

   // #region Properties (7)

   public forumId: string | null = null;
   public hasMoreResults = false;
   public latestRegorings: IComment[] | null = null;
   public limit = 100;
   public offset = 0;
   // TODO: Create a backend service for this.
   public regorHighlights: string[] | null = [];
   public streamMonitor = createMonitor();

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (7)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (4)

   public getRegorings() {
      if (!this.forumId) {
         return;
      }
      return this.commentDataService
         .getLastRegorings(this.forumId, this.limit, this.offset)
         .pipe(monitor(this.streamMonitor))
         .subscribe((regorings) => {
            if (this.latestRegorings == null) {
               this.latestRegorings = [];
            }
            this.hasMoreResults = regorings.length === this.limit;
            this.latestRegorings.push(...regorings);
         });
   }

   public incrementOffset() {
      this.offset += this.limit;
   }

   public ngOnInit() {
      this.activatedRoute.params.subscribe((params) => {
         this.hasMoreResults = true;
         this.offset = 0;
         this.latestRegorings = null;
         this.forumId = params.forumId;
         this.essentialDataService
            .getRegorAllTokens()
            .pipe(monitor(this.streamMonitor))
            .subscribe((regorAllTokens) => {
               this.regorHighlights = regorAllTokens.map((x) => x.token);
               this.getRegorings();
            });
      });
   }

   public resetAndUpdate() {
      this.latestRegorings = [];
      this.offset = 0;
      this.getRegorings();
   }

   // #endregion Public Methods (4)
}
