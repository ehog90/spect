import { Component, OnInit } from '@angular/core';
import { ICommentWithPastes } from '@app/interfaces';
import { WithDispose } from '@app/mixins/with-dispose';
import { CommentDataService } from '@services/data/comment-data.service';
import { Subscription } from 'rxjs';
import { createMonitor, monitor } from 'rxjs-stream-monitor';
import { Mixin } from 'ts-mixer';

@Component({
   selector: 'regor-pastes',
   templateUrl: './pastes.component.html',
   styleUrls: ['./pastes.component.scss'],
})
export class PastesComponent extends Mixin(WithDispose) implements OnInit {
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
      this.pastesSubscription?.unsubscribe();

      this.pastesSubscription = this.commentDataService
         .getPastes()
         .pipe(monitor(this.streamMonitor), this.addAsDisposable())
         .subscribe((pastes) => {
            this.pastes = pastes.filter((x) => !!x.originalComment);
         });
   }

   public ngOnInit() {
      this.getPastes();
   }

   // #endregion Public Methods (2)
}
