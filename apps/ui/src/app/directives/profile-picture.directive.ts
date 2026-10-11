import { Directive, ElementRef, OnChanges, Renderer2, inject, input } from '@angular/core';

@Directive({
   selector: '[regorProfilePicture]',
   standalone: true,
})
export class ProfilePictureDirective implements OnChanges {
   private element = inject(ElementRef);
   private renderer = inject(Renderer2);

   // #region Properties (1)

   public readonly userName = input<string>(undefined, { alias: 'regorProfilePicture' });

   public readonly pictureTarget = input<'BG' | 'SRC'>('SRC');

   public readonly pictureEnabled = input(true);

   // #endregion Properties (1)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnChanges(): void {
      const userName = this.userName();
      if (!userName || !this.pictureEnabled()) {
         return;
      }
      if (this.pictureTarget() === 'SRC') {
         this.renderer.setAttribute(
            this.element.nativeElement,
            'src',
            'https://disqus.com/api/users/avatars/' + userName + '.jpg',
         );
      } else {
         this.renderer.setStyle(
            this.element.nativeElement,
            'background-image',
            'url(https://disqus.com/api/users/avatars/' + userName + '.jpg)',
         );
      }
   }

   // #endregion Public Methods (1)
}
