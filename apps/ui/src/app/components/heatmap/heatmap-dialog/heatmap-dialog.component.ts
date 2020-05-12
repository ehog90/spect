import { Component, OnInit } from '@angular/core';
import { IUser } from '@app/interfaces';
import { BsModalRef } from 'ngx-bootstrap/modal';

@Component({
   selector: 'regor-heatmap-dialog',
   templateUrl: './heatmap-dialog.component.html',
   styleUrls: ['./heatmap-dialog.component.scss'],
})
export class HeatmapDialogComponent implements OnInit {
   // #region Properties (1)

   public userData: IUser | null;

   // #endregion Properties (1)

   // #region Constructors (1)

   constructor(public bsModalRef: BsModalRef) {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit() {}

   // #endregion Public Methods (1)
}
