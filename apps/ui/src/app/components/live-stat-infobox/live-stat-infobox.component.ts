import { animate, AUTO_STYLE, state, style, transition, trigger } from '@angular/animations';
import { Component, OnInit, inject } from '@angular/core';
import { LiveDataService } from './../../services/live-data.service';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';

@UntilDestroy()
@Component({
   selector: 'regor-live-stat-infobox',
   template: `
      <div>Megnyitás óta:</div>
      <div>
         <span [@tick]="commentsIncoming ? 'incoming' : 'none'" class="p-1 entry">
            <fa-icon icon="comments" class="me-1 me-md-2"></fa-icon> {{ liveDataService.commentsCount }}
         </span>
         <span [@tick]="upvotesIncoming ? 'incoming' : 'none'" class="p-1 entry">
            <fa-icon icon="thumbs-up" class="me-1 me-md-2"></fa-icon> {{ liveDataService.upvotesCount }}
         </span>
         <span [@tick]="downvotesIncoming ? 'incoming' : 'none'" class="p-1 entry">
            <fa-icon icon="thumbs-down" class="me-1 me-md-2"></fa-icon>
            {{ liveDataService.downvotesCount }}
         </span>
      </div>
   `,
   styleUrls: ['./live-stat-infobox.component.scss'],
   animations: [
      trigger('tick', [
         state('incoming', style({ opacity: '0.5' })),
         state('none', style({ opacity: AUTO_STYLE })),
         transition('* <=> *', animate(200)),
      ]),
   ],
   standalone: true,
   imports: [FaIconComponent],
})
export class LiveStatInfoboxComponent implements OnInit {
   liveDataService = inject(LiveDataService);

   // #region Properties (7)

   private _commentsTimer: any;
   private _downvotesTimer: any;
   private _timeout = 200;
   private _upvotesTimer: any;

   public commentsIncoming = false;
   public downvotesIncoming = false;
   public upvotesIncoming = false;

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (7)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit(): void {
      this.liveDataService.tickEvents.pipe(untilDestroyed(this)).subscribe((v) => {
         if (v.eventType === 'VOTE' && v.voteDirection === 1) {
            clearTimeout(this._upvotesTimer);
            this.upvotesIncoming = true;
            this._upvotesTimer = setTimeout(() => {
               this.upvotesIncoming = false;
            }, this._timeout);
         } else if (v.eventType === 'VOTE' && v.voteDirection === -1) {
            clearTimeout(this._downvotesTimer);
            this.downvotesIncoming = true;
            this._downvotesTimer = setTimeout(() => {
               this.downvotesIncoming = false;
            }, this._timeout);
         } else if (v.eventType === 'COMMENT') {
            clearTimeout(this._commentsTimer);
            this.commentsIncoming = true;
            this._commentsTimer = setTimeout(() => {
               this.commentsIncoming = false;
            }, this._timeout);
         }
      });
   }

   // #endregion Public Methods (1)
}
