import { Pipe, PipeTransform } from '@angular/core';
import { formatDistanceToNow } from 'date-fns/formatDistanceToNow';

@Pipe({
   name: 'formatToNow',
   standalone: true,
})
export class FormatToNowPipe implements PipeTransform {
   transform(value: Date | null | undefined, ...args: unknown[]): unknown {
      if (!value) {
         return '-';
      }
      return formatDistanceToNow(value, { addSuffix: true, includeSeconds: true })
         .replace('kevesebb mint', '< ')
         .replace('körülbelül', 'kb.')
         .replace('cel ezelőtt', 'e')
         .replace('ával ezelőtt', 'ája')
         .replace('pal ezelőtt', 'ja')
         .replace('vel ezelőtt', 'e');
   }
}
