import { Component, input } from '@angular/core';

@Component({
   selector: 'regor-svg-glyph',
   template: ` <ng-content /> `,
   styleUrls: ['./svg-glyph.component.scss'],
   standalone: true,
})
export class SvgGlyphComponent {
   // #region Properties (1)

   public readonly tooltip = input('');

   // #endregion Properties (1)
}
