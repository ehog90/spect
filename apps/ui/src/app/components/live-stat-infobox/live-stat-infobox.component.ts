import { animate, AUTO_STYLE, state, style, transition, trigger } from '@angular/animations';
import { Component, OnInit } from '@angular/core';
import { WithDispose } from '@app/mixins/with-dispose';
import { Mixin } from 'ts-mixer';

import { LiveDataService } from './../../services/live-data.service';

@Component({
   selector: 'regor-live-stat-infobox',
   templateUrl: './live-stat-infobox.component.html',
   styleUrls: ['./live-stat-infobox.component.scss'],
   animations: [
      trigger('tick', [
         state('incoming', style({ opacity: '0.5' })),
         state('none', style({ opacity: AUTO_STYLE })),
         transition('* <=> *', animate(200)),
      ]),
   ],
})
export class LiveStatInfoboxComponent extends Mixin(WithDispose) implements OnInit {
   // #region Properties (3)

   private _timeout = 200;
   private _upvotesTimer: NodeJS.Timer;
   private _downvotesTimer: NodeJS.Timer;
   private _commentsTimer: NodeJS.Timer;

   public upvotesIncoming = false;
   public downvotesIncoming = false;
   public commentsIncoming = false;

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor(public liveDataService: LiveDataService) {
      super();
   }

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit(): void {
      this.liveDataService.tickEvents.pipe(this.addAsDisposable()).subscribe((v) => {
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
