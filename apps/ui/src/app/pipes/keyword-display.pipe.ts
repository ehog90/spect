import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
   name: 'keywordDisplay',
   standalone: true,
})
export class KeywordDisplayPipe implements PipeTransform {
   // #region Public Methods (1)

   public transform(value: string, args?: any): any {
      return value.replace(new RegExp('\n', 'g'), '⤦');
   }

   // #endregion Public Methods (1)
}
