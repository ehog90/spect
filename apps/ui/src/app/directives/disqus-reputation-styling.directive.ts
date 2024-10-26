import { Directive, ElementRef, Input, Renderer2, inject } from '@angular/core';

@Directive({
   selector: '[regorDisqusReputationStyling]',
   standalone: true,
})
export class DisqusReputationStylingDirective {
   private element = inject(ElementRef);
   private renderer = inject(Renderer2);

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Accessors (1)

   @Input()
   public set reputation(value: string) {
      if (!value) {
         return;
      }
      if (value.indexOf('Low') > -1) {
         this.renderer.addClass(this.element.nativeElement, 'bg-danger');
      } else if (value.indexOf('Average') > -1) {
         this.renderer.addClass(this.element.nativeElement, 'bg-info');
      } else {
         this.renderer.addClass(this.element.nativeElement, 'bg-success');
      }
   }

   // #endregion Public Accessors (1)
}
