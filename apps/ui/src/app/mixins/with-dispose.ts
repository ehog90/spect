import { OnDestroy } from '@angular/core';
import { MonoTypeOperatorFunction, Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

import { Constructor } from './mixins.base';

export interface IWithAutoDispose {
   addAsDisposable<T>(): MonoTypeOperatorFunction<T>;
}

export function WithAutoDispose<T extends Constructor<{}>>(Base: T = class {} as any) {
   return class implements IWithAutoDispose, OnDestroy {
      private destroySubject = new Subject<void>();
      public ngOnDestroy(): void {
         this.destroySubject.next();
         this.destroySubject.complete();
      }

      public addAsDisposable<T>(): MonoTypeOperatorFunction<T> {
         return takeUntil<T>(this.destroySubject);
      }
   };
}
