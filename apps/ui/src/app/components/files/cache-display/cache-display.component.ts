import { Component, Input } from '@angular/core';
import { DatePipe } from '@angular/common';

@Component({
   selector: 'regor-cache-display',
   template: `
      <div class="row">
         <div class="col-12">
            <div class="card bg-dark text-primary">
               <div class="card-body">
                  <div>Cache ideje</div>
                  <div>{{ time | date: 'MM-dd HH:mm:ss' }}</div>
               </div>
            </div>
         </div>
      </div>
   `,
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
