import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
   name: 'textLimit',
   standalone: true,
})
export class TextLimitPipe implements PipeTransform {
   // #region Public Methods (1)

   public transform(value: string, length: number): any {
      length = length ? length : 50;
      if (value && value.length > length) {
         return value.substr(0, length) + '…';
      }
      return value;
   }

   // #endregion Public Methods (1)
}
