import { Component, Input, OnInit } from '@angular/core';

@Component({
   selector: 'regor-spect-logo',
   templateUrl: './spect-logo.component.html',
   styleUrls: ['./spect-logo.component.scss'],
})
export class SpectLogoComponent implements OnInit {
   @Input()
   public inverseColor = false;
   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit() {}

   // #endregion Public Methods (1)
}
