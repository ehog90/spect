import {Directive, ElementRef, Input, Renderer2} from '@angular/core';

@Directive({
  selector: '[regorDisqusReputationStyling]'
})
export class DisqusReputationStylingDirective {

  constructor(private element: ElementRef, private renderer: Renderer2) {
  }

  @Input()
  public set reputation(value: string) {
    if (!value) {
      return;
    }
    if (value.indexOf('Low') > -1) {
      this.renderer.addClass(this.element.nativeElement, 'badge-dander');
    } else if (value.indexOf('Average') > -1) {
      this.renderer.addClass(this.element.nativeElement, 'badge-info');
    } else {
      this.renderer.addClass(this.element.nativeElement, 'badge-success');
    }
  }

}
