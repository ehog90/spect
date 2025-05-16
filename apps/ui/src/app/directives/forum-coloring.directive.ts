import { Directive, ElementRef, Input, inject } from '@angular/core';
import { IVisualData } from '@app/interfaces';

@Directive({
   selector: '[regorForumColoring]',
   standalone: true,
})
export class ForumColoringDirective {
   private element = inject(ElementRef);

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Accessors (5)

   @Input()
   public set bgColor(value: string) {
      if (!value) {
         return;
      }
      this.element.nativeElement.style.backgroundColor = value;
   }

   @Input()
   public set bgColorOpaque(value: string) {
      if (!value) {
         return;
      }
      this.element.nativeElement.style.backgroundColor = value + 'DD';
   }

   @Input()
   public set brColor(value: string) {
      if (!value) {
         return;
      }
      this.element.nativeElement.style.borderColor = `${value}`;
   }

   @Input()
   public set fgColor(value: string) {
      if (!value) {
         return;
      }
      this.element.nativeElement.style.color = value;
   }

   @Input()
   public set fgColorSvg(value: string) {
      if (!value) {
         return;
      }
      this.element.nativeElement.style.fill = value;
   }

   @Input()
   public set visualData(value: IVisualData) {
      if (!value) {
         return;
      }
      this.bgColor = value.backgroundColor;
      this.fgColor = value.foregroundColor;
   }

   @Input()
   public set visualDataInverse(value: IVisualData) {
      if (!value) {
         return;
      }
      this.fgColor = value.backgroundColor;
      this.bgColor = value.foregroundColor;
   }

   // #endregion Public Accessors (5)
}
