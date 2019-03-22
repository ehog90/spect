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
        const data = JSON.parse(x.data);
        this.zone.run(() => observer.next(data));
        if (eventSource.readyState === 2) {
          eventSource.close();
          this.zone.run(() => observer.complete());
        }
      };
      eventSource.onerror = (x) => {
        eventSource.close();
        this.zone.run(() => {
          if (eventSource.readyState !== 2) {
            observer.error(x);
          }
          observer.complete();
        });
      };
      return () => {
        this.zone.run(() => {
          eventSource.close();
          observer.complete();
        });
      };
    });
  }
}
