import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { WithDispose } from '@app/mixins/with-dispose';
import { tileStaggeringAnimations } from '@constants/animations';
import { Mixin } from 'ts-mixer';

type PicturesToDisplay = 'ALL' | 'GIF' | 'STILL';

@Component({
   selector: 'regor-media-view',
   templateUrl: './media-view.component.html',
   styleUrls: ['./media-view.component.scss'],
   animations: [tileStaggeringAnimations],
})
export class MediaViewComponent extends Mixin(WithDispose) implements OnInit {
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
      this.activatedRoute.params.pipe(this.addAsDisposable()).subscribe((x) => {
         this.userId = x?.userId === 'all' ? null : x?.userId;
      });
   }

   // #endregion Public Methods (1)
}
