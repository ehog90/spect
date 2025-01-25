/* eslint-disable @typescript-eslint/no-explicit-any */
import { Directive, HostListener } from '@angular/core';

declare const $: any;

@Directive({
   selector: '[regorMenuItem]',
   standalone: true,
})
export class MenuItemDirective {
   // #region Public Methods (1)

   @HostListener('click') public onClick() {
      $('#top-bar').collapse('hide');
   }

   // #endregion Public Methods (1)
}
