import { Directive, HostListener } from '@angular/core';

declare const $: any;

@Directive({
   selector: '[regorMenuItem]',
})
export class MenuItemDirective {
   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   @HostListener('click') public onClick() {
      $('#top-bar').collapse('hide');
   }

   // #endregion Public Methods (1)
}
