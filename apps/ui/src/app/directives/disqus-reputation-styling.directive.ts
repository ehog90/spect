import { Directive, ElementRef, Input, Renderer2 } from '@angular/core';

@Directive({
   selector: '[regorDisqusReputationStyling]',
})
export class DisqusReputationStylingDirective {
   // #region Constructors (1)

   constructor(private element: ElementRef, private renderer: Renderer2) {}

   // #endregion Constructors (1)

   // #region Public Accessors (1)

   @Input()
   public set reputation(value: string) {
      if (!value) {
         return;
      }
      if (value.indexOf('Low') > -1) {
         this.renderer.addClass(this.element.nativeElement, 'badge-danger');
      } else if (value.indexOf('Average') > -1) {
         this.renderer.addClass(this.element.nativeElement, 'badge-info');
      } else {
         this.renderer.addClass(this.element.nativeElement, 'badge-success');
      }
   }

   // #endregion Public Accessors (1)
}
