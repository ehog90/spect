import { signal, Signal, WritableSignal } from '@angular/core';
import { Observable, OperatorFunction } from 'rxjs';

/**
 * Local, in-place replacement for the `rxjs-stream-monitor` package.
 *
 * A `StreamMonitor` tracks whether an async source is in-flight (`isActive`),
 * how many values it has emitted (`pumps`) and the last error. Two shapes exist:
 * - `StreamMonitor` — a plain mutable object, driven by the {@link monitor} operator.
 * - `MonitorSignal` — an Angular signal of a `StreamMonitor`, driven by the
 *   {@link monitorSignal} operator; read in templates as `sig().isActive`.
 */
export type StreamMonitor = {
   error: unknown | null;
   isActive: boolean;
   pumps: number;
};

export interface MonitorSignal extends Signal<StreamMonitor> {
   decrementPumps(): void;
   incrementPumps(): void;
   reset(): void;
   resetError(): void;
   setActive(): void;
   setError(error: unknown | null): void;
   setInactive(): void;
   setPumps(pumps: number): void;
}

const initialState = (): StreamMonitor => ({ isActive: false, pumps: 0, error: null });

/** Creates a plain, mutable `StreamMonitor` object. */
export function createMonitor(): StreamMonitor {
   return initialState();
}

/** Creates a writable signal of `StreamMonitor` augmented with mutator methods. */
export function createMonitorSignal(): MonitorSignal {
   const sig = signal<StreamMonitor>(initialState()) as WritableSignal<StreamMonitor> & MonitorSignal;

   sig.setActive = () => sig.update((sm) => ({ ...sm, isActive: true }));
   sig.setInactive = () => sig.update((sm) => ({ ...sm, isActive: false }));
   sig.setError = (error) => sig.update((sm) => ({ ...sm, error }));
   sig.resetError = () => sig.update((sm) => ({ ...sm, error: null }));
   sig.incrementPumps = () => sig.update((sm) => ({ ...sm, pumps: sm.pumps + 1 }));
   sig.decrementPumps = () => sig.update((sm) => ({ ...sm, pumps: Math.max(sm.pumps - 1, 0) }));
   sig.setPumps = (pumps) => sig.update((sm) => ({ ...sm, pumps }));
   sig.reset = () => sig.set(initialState());

   return sig;
}

/** RxJS operator that drives a {@link MonitorSignal} from a source observable's lifecycle. */
export function monitorSignal<T>(streamMonitor: MonitorSignal): OperatorFunction<T, T> {
   return (source$) =>
      new Observable<T>((observer) => {
         streamMonitor.reset();
         streamMonitor.setActive();

         return source$.subscribe({
            next: (value) => {
               streamMonitor.incrementPumps();
               observer.next(value);
            },
            error: (error) => {
               streamMonitor.setInactive();
               streamMonitor.setError(error);
               observer.error(error);
            },
            complete: () => {
               streamMonitor.setInactive();
               observer.complete();
            },
         });
      });
}

/** RxJS operator that drives a plain {@link StreamMonitor} object from a source observable's lifecycle. */
export function monitor<T>(streamMonitor: StreamMonitor): OperatorFunction<T, T> {
   return (source$) =>
      new Observable<T>((observer) => {
         streamMonitor.isActive = true;
         streamMonitor.error = null;
         streamMonitor.pumps = 0;

         return source$.subscribe({
            next: (value) => {
               streamMonitor.pumps += 1;
               observer.next(value);
            },
            error: (error) => {
               streamMonitor.isActive = false;
               streamMonitor.error = error;
               observer.error(error);
            },
            complete: () => {
               streamMonitor.isActive = false;
               observer.complete();
            },
         });
      });
}

/** Awaits a promise while marking the given {@link StreamMonitor} active; returns null on error. */
export async function monitorPromise<T>(
   streamMonitor: StreamMonitor,
   promise: Promise<T>,
): Promise<T | null> {
   try {
      streamMonitor.isActive = true;
      const result = await promise;
      streamMonitor.isActive = false;
      return result;
   } catch (error) {
      streamMonitor.isActive = false;
      streamMonitor.error = error;
      return null;
   }
}
