import { Pipe, PipeTransform } from '@angular/core';
import { parenthesis } from '@app/utils/text';

@Pipe({
   name: 'parenthesis',
   standalone: true,
})
export class ParenthesisPipe implements PipeTransform {
   transform(value: unknown, ...args: unknown[]): unknown {
      return parenthesis(value);
      return !value ? '' : `(${value})`;
   }
}
