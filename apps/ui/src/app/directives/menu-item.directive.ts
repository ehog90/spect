import {Directive, HostListener} from '@angular/core';

declare const $: any;

@Directive({
  selector: '[regorMenuItem]'
})
export class MenuItemDirective {

  @HostListener('click') public onClick() {
    $('#top-bar').collapse('hide');
  }

  constructor() {
  }

}
