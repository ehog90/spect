import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { ChronologyView, Comment } from '@app/types/comment.type';
import { Thread, ThreadStatPoint, ThreadUserActivity } from '@app/types/thread.type';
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

   public getThreadCronology(threadId: string, limit = 50, cursor: string | null = null): Observable<ChronologyView> {
      const params: Record<string, string> = { limit: limit.toString() };
      if (cursor) {
         params['cursor'] = cursor;
      }
      return this.http
         .get<ChronologyView>(`/api/threads/chronology/${threadId}`, { params })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public searchThread(searchString: string, limit = 10): Observable<Thread[]> {
      return this.http
         .get<Thread[]>(`/api/threads/search`, {
            params: { searchString, limit: limit.toString() },
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public searchThreadStream(searchString: string, limit = 10): Observable<Thread> {
      const params = new URLSearchParams({ searchString, limit: limit.toString() });
      return this.serverSentEvents.serverSendEventsFetch<Thread>(`/api/threads/search/stream?${params}`);
   }

   public getLastThreads(hours = 24, limit = 100, search: string | null = null): Observable<Thread[]> {
      return this.http
         .get<Thread[]>(`/api/threads`, {
            params: { hours: hours.toString(), limit: limit.toString(), search: search ? search : '' },
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   /**
    * Per-thread activity in `bucketMinutes` wide buckets (10, or 1, 2 or 5), oldest first. `hours > 0` restricts to buckets starting within
    * the last `hours`. Errors (incl. 404 for threads without a stats document) resolve to an empty list: this
    * feeds decorative histograms rendered for every list item, so a toast per failed card would be noise.
    */
   public getThreadStats(threadId: string, hours = 0, bucketMinutes = 10): Observable<ThreadStatPoint[]> {
      const params: Record<string, number> = {};
      if (hours > 0) params['hours'] = hours;
      if (bucketMinutes !== 10) params['bucketMinutes'] = bucketMinutes;
      return this.http
         .get<ThreadStatPoint[]>(`/api/threads/${threadId}/stats`, { params })
         .pipe(catchError(() => of([] as ThreadStatPoint[])));
   }

   public getThread(threadId: string): Observable<Thread> {
      return this.http.get<Thread>(`/api/threads/${encodeURIComponent(threadId)}`);
   }

   /** The comments of the thread in which the AI pipeline found a place, newest first. */
   /** The thread's comments with a place; with `minZoom` only the places at least that precise. */
   public getThreadPlaces(threadId: string, minZoom = 0): Observable<Comment[]> {
      const params = minZoom > 0 ? { minZoom } : {};
      return this.http.get<Comment[]>(`/api/threads/${encodeURIComponent(threadId)}/places`, { params });
   }

   public getThreadUserActivity(threadId: string, bucketMinutes = 10): Observable<ThreadUserActivity> {
      const params: Record<string, number> = bucketMinutes === 10 ? {} : { bucketMinutes };
      return this.http.get<ThreadUserActivity>(`/api/threads/${encodeURIComponent(threadId)}/user-activity`, {
         params,
      });
   }

   public getThreadsForToday(limit = 100, search: string | null = null): Observable<Thread[]> {
      return this.http
         .get<Thread[]>(`/api/threads/today`, {
            params: { limit: limit.toString(), search: search ? search : '' },
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }
}
