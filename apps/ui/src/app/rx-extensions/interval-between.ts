import { interval, Observable, OperatorFunction, zip } from 'rxjs';
import { map } from 'rxjs/operators';

export function intervalBetween<T>(time: number): OperatorFunction<T, T> {
   const intervalObservable = interval(time);
   return (source$: Observable<T>): Observable<T> => {
      return zip(intervalObservable, source$).pipe(map(([_, source]) => source));
   };
}
