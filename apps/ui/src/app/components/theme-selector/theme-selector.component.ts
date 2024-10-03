import { Component, Input, OnInit } from '@angular/core';

@Component({
   selector: 'regor-theme-selector',
   templateUrl: './theme-selector.component.html',
   styleUrls: ['./theme-selector.component.scss'],
   standalone: true,
})
export class ThemeSelectorComponent implements OnInit {
   // #region Properties (3)

   @Input()
   public backgroundColor = 'red';
   @Input()
   public foregroundColor = 'white';
   @Input()
   public name: string;

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit() {}

   // #endregion Public Methods (1)
}
