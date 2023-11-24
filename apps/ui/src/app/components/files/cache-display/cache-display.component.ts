import { Component, Input } from '@angular/core';

@Component({
   selector: 'regor-cache-display',
   templateUrl: './cache-display.component.html',
   styleUrls: ['./cache-display.component.scss'],
})
export class CacheDisplayComponent {
   // #region Properties (1)

   @Input()
   public time: string | Date | null;

   // #endregion Properties (1)
}
