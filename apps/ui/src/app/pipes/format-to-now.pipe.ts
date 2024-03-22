import { Pipe, PipeTransform } from '@angular/core';
import { formatDistanceToNow } from 'date-fns/formatDistanceToNow';

@Pipe({
   name: 'formatToNow',
})
export class FormatToNowPipe implements PipeTransform {
   transform(value: Date | null | undefined, ...args: unknown[]): unknown {
      if (!value) {
         return '-';
      }
      return formatDistanceToNow(value, { addSuffix: true, includeSeconds: true }).replace(
         'körülbelül',
         'kb.',
      );
   }
}
