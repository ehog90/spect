import {Directive, HostListener} from '@angular/core';

declare const $: any;

@Directive({
  selector: '[regorMenuItem]'
})
export class MenuItemDirective {

  @HostListener('click') onClick() {
    $('#top-bar').collapse('hide');
  }

  constructor() {
  }

}
