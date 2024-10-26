import { Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { tileStaggeringAnimations } from '@constants/animations';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { MediaContainerComponent } from '../media-container/media-container.component';
@UntilDestroy()
@Component({
   selector: 'regor-media-view',
   template: ` <regor-media-container [userId]="userId"></regor-media-container> `,
   styleUrls: ['./media-view.component.scss'],
   animations: [tileStaggeringAnimations],
   standalone: true,
   imports: [MediaContainerComponent],
})
export class MediaViewComponent implements OnInit {
   private activatedRoute = inject(ActivatedRoute);

   // #region Properties (1)

   public userId!: string;

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (1)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit() {
      this.activatedRoute.params.pipe(untilDestroyed(this)).subscribe((x) => {
         this.userId = x?.userId === 'all' ? null : x?.userId;
      });
   }

   // #endregion Public Methods (1)
}
