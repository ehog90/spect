import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
   name: 'commentHeader',
   standalone: true,
})
export class CommentHeaderPipe implements PipeTransform {
   // #region Public Methods (1)

   public transform(value: string, args?: any): any {
      if (!value || typeof value !== 'string') {
         return value;
      }
      return value.length > 70 ? value.substr(0, 70) + '…' : value;
   }

   // #endregion Public Methods (1)
}
