import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { IChronologyView, IThread, IThreadStatPoint } from '@app/interfaces';
import { defaultHttpErrorHandlingToastr } from '@rx/toastr-http-error-handler';
import { ServerSentEventsService } from '@services/server-sent-events.service';
import { TimezoneService } from '@services/timezone.service';
import { ToastService } from '@services/toast.service';
import { Observable, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

@Injectable({
   providedIn: 'root',
})
export class ThreadDataService {
   private http = inject(HttpClient);
   private serverSentEvents = inject(ServerSentEventsService);
   private timezoneService = inject(TimezoneService);
   private toastr = inject(ToastService);

   constructor() {}

   public getThreadCronology(threadId: string): Observable<IChronologyView> {
      return this.http
         .get<IChronologyView>(`/api/threads/chronology/${threadId}`)
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public searchThread(searchString: string, limit = 10): Observable<IThread[]> {
      return this.http
         .get<IThread[]>(`/api/threads/search`, {
            params: { searchString, limit: limit.toString() },
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public searchThreadStream(searchString: string, limit = 10): Observable<IThread> {
      const params = new URLSearchParams({ searchString, limit: limit.toString() });
      return this.serverSentEvents.serverSendEventsFetch<IThread>(`/api/threads/search/stream?${params}`);
   }

   public getLastThreads(hours = 24, limit = 100, search: string | null = null): Observable<IThread[]> {
      return this.http
         .get<IThread[]>(`/api/threads`, {
            params: { hours: hours.toString(), limit: limit.toString(), search: search ? search : '' },
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   /**
    * Per-thread activity in 10-minute buckets, oldest first. `hours > 0` restricts to buckets starting within
    * the last `hours`. Errors (incl. 404 for threads without a stats document) resolve to an empty list: this
    * feeds decorative histograms rendered for every list item, so a toast per failed card would be noise.
    */
   public getThreadStats(threadId: string, hours = 0): Observable<IThreadStatPoint[]> {
      const params = hours > 0 ? { hours: hours.toString() } : {};
      return this.http
         .get<IThreadStatPoint[]>(`/api/threads/${threadId}/stats`, { params })
         .pipe(catchError(() => of([] as IThreadStatPoint[])));
   }

   public getThreadsForToday(limit = 100, search: string | null = null): Observable<IThread[]> {
      return this.http
         .get<IThread[]>(`/api/threads/today`, {
            params: { limit: limit.toString(), search: search ? search : '' },
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }
}
