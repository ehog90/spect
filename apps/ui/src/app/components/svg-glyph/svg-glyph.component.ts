import { Component, Input } from '@angular/core';

@Component({
   selector: 'regor-svg-glyph',
   template: ` <ng-content></ng-content> `,
   styleUrls: ['./svg-glyph.component.scss'],
   standalone: true,
})
export class SvgGlyphComponent {
   // #region Properties (1)

   @Input() public tooltip = '';

   // #endregion Properties (1)
}
