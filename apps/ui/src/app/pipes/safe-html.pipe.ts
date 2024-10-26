import { Pipe, PipeTransform, inject } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';

@Pipe({
   name: 'safeHtml',
   standalone: true,
})
export class SafeHtmlPipe implements PipeTransform {
   private sanitizer = inject(DomSanitizer);

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public transform(html) {
      return this.sanitizer.bypassSecurityTrustHtml(html);
   }

   // #endregion Public Methods (1)
}
