import { Directive, ElementRef, Input, OnChanges, Renderer2 } from '@angular/core';

@Directive({
   selector: '[regorProfilePicture]',
   standalone: true,
})
export class ProfilePictureDirective implements OnChanges {
   // #region Properties (1)

   @Input('regorProfilePicture') public userName: string;

   @Input() public pictureTarget: 'BG' | 'SRC' = 'SRC';

   @Input() public pictureEnabled = true;

   // #endregion Properties (1)

   // #region Constructors (1)

   constructor(
      private element: ElementRef,
      private renderer: Renderer2,
   ) {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnChanges(): void {
      if (!this.userName || !this.pictureEnabled) {
         return;
      }
      if (this.pictureTarget === 'SRC') {
         this.renderer.setAttribute(
            this.element.nativeElement,
            'src',
            'https://disqus.com/api/users/avatars/' + this.userName + '.jpg',
         );
      } else {
         this.renderer.setStyle(
            this.element.nativeElement,
            'background-image',
            'url(https://disqus.com/api/users/avatars/' + this.userName + '.jpg)',
         );
      }
   }

   // #endregion Public Methods (1)
}
