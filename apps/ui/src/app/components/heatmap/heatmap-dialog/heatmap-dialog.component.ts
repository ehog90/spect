import { Component, OnInit, inject } from '@angular/core';
import { IUser, IUserActivity } from '@app/interfaces';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { HeatmapComponent } from '../heatmap/heatmap.component';

@Component({
   selector: 'regor-heatmap-dialog',
   templateUrl: './heatmap-dialog.component.html',
   styleUrls: ['./heatmap-dialog.component.scss'],
   standalone: true,
   imports: [HeatmapComponent],
})
export class HeatmapDialogComponent implements OnInit {
   bsModalRef = inject(BsModalRef);

   // #region Properties (2)

   public activity: IUserActivity | null;
   public userData: IUser | null;

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (2)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit() {}

   // #endregion Public Methods (1)
}
