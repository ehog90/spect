import { Injectable, NgZone } from "@angular/core";
import { async } from "@angular/core/testing";
import { timer, Observable } from "rxjs";

@Injectable({
  providedIn: "root"
})
export class ServerSentEventsService {
  constructor(private zone: NgZone) {}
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
}
