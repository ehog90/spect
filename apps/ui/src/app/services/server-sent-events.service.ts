import { Injectable, NgZone } from "@angular/core";
import { Observable } from "rxjs";

@Injectable({
  providedIn: "root"
})
export class ServerSentEventsService {
  constructor(private zone: NgZone) {}

  public serverSendEventsFetch<T>(url: string): Observable<T> {
    return new Observable((observer) => {
      const eventSource = new EventSource(url);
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
      eventSource.onerror = (x) => {
        eventSource.close();
        this.zone.runOutsideAngular(() => {
          if (eventSource.readyState !== 2) {
            observer.error(x);
          }
          observer.complete();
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
