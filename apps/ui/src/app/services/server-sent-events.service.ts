import { Injectable, NgZone, inject } from '@angular/core';
import { Observable, timer } from 'rxjs';

@Injectable({
   providedIn: 'root',
})
export class ServerSentEventsService {
   private zone = inject(NgZone);

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public serverSendEventsFetch<T>(url: string): Observable<T> {
      return new Observable((observer) => {
         const eventSource = new EventSource(url);
         const timerObservable = timer(50, 50);
         const timerSubscription = timerObservable.subscribe((_) => {
            if (eventSource.readyState === 2) {
               timerSubscription.unsubscribe();
               observer.complete();
            }
         });
         eventSource.onmessage = (x) => {
            this.zone.runOutsideAngular(() => {
               const data = JSON.parse(x.data);
               observer.next(data);
            });
            if (eventSource.readyState === 2) {
               eventSource.close();
               this.zone.runOutsideAngular(() => observer.complete());
            }
         };
         eventSource.onerror = (error) => {
            eventSource.close();
            this.zone.runOutsideAngular(() => {
               if (eventSource.readyState !== 2) {
                  observer.error(error);
               } else {
                  observer.complete();
               }
            });
         };
         return () => {
            this.zone.runOutsideAngular(() => {
               eventSource.close();
               observer.complete();
            });
         };
      });
   }

   // #endregion Public Methods (1)
}
