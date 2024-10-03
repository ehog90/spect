import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
   name: 'reputation',
   standalone: true,
})
export class ReputationPipe implements PipeTransform {
   // #region Public Methods (1)

   public transform(value: string, args?: any): any {
      if (value.indexOf('Low') > -1) {
         return 'alacsony - troll';
      } else if (value.indexOf('Average') > -1) {
         return 'átlagos';
      } else {
         return 'magas';
      }
   }

   // #endregion Public Methods (1)
}
