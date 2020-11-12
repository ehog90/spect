import { Directive, OnDestroy } from '@angular/core';
import { MonoTypeOperatorFunction, Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

@Directive()
// tslint:disable-next-line: directive-class-suffix
export class WithDispose implements OnDestroy {
   private destroySubject = new Subject<void>();
   public ngOnDestroy(): void {
      this.destroySubject.next();
      this.destroySubject.complete();
   }

   public addAsDisposable<T>(): MonoTypeOperatorFunction<T> {
      return takeUntil<T>(this.destroySubject);
   }
}
