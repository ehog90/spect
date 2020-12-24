import { from, toArray } from 'ix/iterable';
import { distinct } from 'ix/iterable/operators';

export function addUniq<T>(array: T[], item: T, fn?: (T) => any): T[] {
   if (!fn) {
      fn = (itemInArray) => itemInArray;
   }
   const newArray = [...array, item];
   return from(newArray).pipe(distinct(fn)).pipe(toArray);
}

export function remove<T>(array: T[], item: T, fn: (T) => boolean): T[] {
   return this.hiddenForums.filter(fn);
}
