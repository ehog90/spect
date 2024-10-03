import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { tileStaggeringAnimations } from '@constants/animations';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { MediaContainerComponent } from '../media-container/media-container.component';
@UntilDestroy()
@Component({
   selector: 'regor-media-view',
   templateUrl: './media-view.component.html',
   styleUrls: ['./media-view.component.scss'],
   animations: [tileStaggeringAnimations],
   standalone: true,
   imports: [MediaContainerComponent],
})
export class MediaViewComponent implements OnInit {
   // #region Properties (1)

   public userId!: string;

   // #endregion Properties (1)

   // #region Constructors (1)

   constructor(private activatedRoute: ActivatedRoute) {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit() {
      this.activatedRoute.params.pipe(untilDestroyed(this)).subscribe((x) => {
         this.userId = x?.userId === 'all' ? null : x?.userId;
      });
   }

   // #endregion Public Methods (1)
}
