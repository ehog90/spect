import { Component, Input } from '@angular/core';
import { DatePipe } from '@angular/common';

@Component({
   selector: 'regor-cache-display',
   templateUrl: './cache-display.component.html',
   styleUrls: ['./cache-display.component.scss'],
   standalone: true,
   imports: [DatePipe],
})
export class CacheDisplayComponent {
   // #region Properties (1)

   @Input()
   public time: string | Date | null;

   // #endregion Properties (1)
}
