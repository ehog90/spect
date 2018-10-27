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
    if (value.indexOf('Low') > 0) {
      this.renderer.addClass(this.element.nativeElement, 'badge-dander');
    } else if (value.indexOf('Average') > 0) {
      this.renderer.addClass(this.element.nativeElement, 'badge-info');
    } else {
      this.renderer.addClass(this.element.nativeElement, 'badge-success');
    }
  }

}
