import { Pipe, PipeTransform } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';

@Pipe({
   name: 'safeHtml',
   standalone: true,
})
export class SafeHtmlPipe implements PipeTransform {
   // #region Constructors (1)

   constructor(private sanitizer: DomSanitizer) {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public transform(html) {
      return this.sanitizer.bypassSecurityTrustHtml(html);
   }

   // #endregion Public Methods (1)
}
