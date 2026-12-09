import { Pipe, PipeTransform } from '@angular/core';

const UNITS: [number, string][] = [
   [365 * 86400, 'é'],
   [30 * 86400, 'hó'],
   [7 * 86400, 'h'],
   [86400, 'n'],
   [3600, 'ó'],
   [60, 'p'],
];

@Pipe({
   name: 'shortAgo',
})
export class ShortAgoPipe implements PipeTransform {
   transform(value: Date | string | null | undefined): string {
      if (!value) {
         return '';
      }
      const seconds = (Date.now() - new Date(value).getTime()) / 1000;
      if (!Number.isFinite(seconds)) {
         return '';
      }
      for (const [size, label] of UNITS) {
         if (seconds >= size) {
            return `${Math.floor(seconds / size)} ${label}`;
         }
      }
      return 'm';
   }
}
