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
    switch (value) {
      case 'Low':
        this.renderer.addClass(this.element.nativeElement, 'badge-dander');
        return;
      case 'Medium':
        this.renderer.addClass(this.element.nativeElement, 'badge-info');
        return;
      default: // High
        this.renderer.addClass(this.element.nativeElement, 'badge-success');
        return;
    }
  }

}
