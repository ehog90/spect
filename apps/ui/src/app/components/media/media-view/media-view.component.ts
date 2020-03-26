import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { maybe } from '@app/maybe/maybe';
import { ObservableComponent } from '@components-base/observable.component';
import { tileStaggeringAnimations } from '@constants/animations';

type PicturesToDisplay = 'ALL' | 'GIF' | 'STILL';

@Component({
   selector: 'regor-media-view',
   templateUrl: './media-view.component.html',
   styleUrls: ['./media-view.component.scss'],
   animations: [tileStaggeringAnimations]
})
export class MediaViewComponent extends ObservableComponent implements OnInit {
   // #region Properties (1)

   public userId!: string;

   // #endregion Properties (1)

   // #region Constructors (1)

   constructor(private activatedRoute: ActivatedRoute) {
      super();
   }

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit() {
      const routeSubscription = this.activatedRoute.params.subscribe(x => {
         maybe(x.userId).do(userId => (this.userId = userId === 'all' ? null : userId));
      });
      this.addSubscription(routeSubscription);
   }

   // #endregion Public Methods (1)
}
