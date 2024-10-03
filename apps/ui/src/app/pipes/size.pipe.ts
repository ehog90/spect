import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
   name: 'regorSize',
   standalone: true,
})
export class SizePipe implements PipeTransform {
   // #region Public Methods (1)

   public transform(value: any, args?: any): any {
      let size: number;
      let unit = 'B';
      if (!value) {
         return '';
      }
      if (value / 1024 ** 2 > 0.8) {
         unit = 'M';
         size = value / 1024 ** 2;
      } else if (value / 1024 > 0.8) {
         unit = 'K';
         size = value / 1024;
      } else {
         size = 0;
      }
      return unit !== 'M' ? Math.round(size) + unit : Math.round(size * 100) / 100 + unit;
   }

   // #endregion Public Methods (1)
}
