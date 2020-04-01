import { Component, OnInit } from '@angular/core';
import { ICommentWithPastes } from '@app/interfaces';
import { maybe } from '@maybe/maybe';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { CommentDataService } from '@services/data/comment-data.service';
import { Subscription } from 'rxjs';

import { ObservableComponent } from './../../components-base/observable.component';

@Component({
   selector: 'regor-pastes',
   templateUrl: './pastes.component.html',
   styleUrls: ['./pastes.component.scss']
})
export class PastesComponent extends ObservableComponent implements OnInit {
   // #region Properties (2)

   public pastes: ICommentWithPastes[] = [];
   public streamMonitor = createMonitor();
   public pastesSubscription: Subscription | null = null;

   // #endregion Properties (2)

   // #region Constructors (1)

   constructor(private commentDataService: CommentDataService) {
      super();
   }

   // #endregion Constructors (1)

   // #region Public Methods (2)

   public getPastes() {
      maybe(this.pastesSubscription).do(x => x.unsubscribe());

      this.pastesSubscription = this.commentDataService
         .getPastes()
         .pipe(monitor(this.streamMonitor))
         .subscribe(pastes => {
            this.pastes = pastes.filter(x => !!x.originalComment);
         });

      this.addSubscription(this.pastesSubscription);
   }

   public ngOnInit() {
      this.getPastes();
   }

   // #endregion Public Methods (2)
}
