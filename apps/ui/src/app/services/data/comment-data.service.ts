import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { CommentSearchContextData } from '@app/entities/comment-search-context';
import { Comment, CommentWithPastes } from '@app/types/comment.type';
import { SlidingWordCloud } from '@app/types/word-cloud.type';
import { simpleQuery } from '@helpers/comment-query.helper';
import { defaultHttpErrorHandlingToastr } from '@rx/toastr-http-error-handler';
import { ServerSentEventsService } from '@services/server-sent-events.service';
import { TimezoneService } from '@services/timezone.service';
import { ToastService } from '@services/toast.service';
import { Observable, forkJoin } from 'rxjs';
import { map } from 'rxjs/operators';

const COMMENT_SEARCH = '/api/comments/search-v2-sse';
export const REGORING_SEARCH = '/api/comments/search-regorings-sse';

@Injectable({
   providedIn: 'root',
})
export class CommentDataService {
   private http = inject(HttpClient);
   private serverSentEvents = inject(ServerSentEventsService);
   private timezoneService = inject(TimezoneService);
   private toastr = inject(ToastService);

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (11)

   public getCommentById(commentId: string): Observable<Comment> {
      return this.http
         .get<Comment>(`/api/comments/${commentId}`)
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   /** Up to 1000 comments by Disqus id, in the order of the ids; unknown ids are skipped. */
   /**
    * The comments of the last `hours` in which the AI pipeline found a place, newest first. No `forumIds`: every
    * forum. Without `limit` the backend's default (1000). With `minZoom` only the places at least that precise
    * (not approximate, at least that zoom); the backend leaves the others out and counts the limit after it.
    */
   public getLocatedComments(hours: number, forumIds: string[] = [], limit?: number, minZoom = 0): Observable<Comment[]> {
      const params = { hours, forumIds, ...(limit === undefined ? {} : { limit }), ...(minZoom > 0 ? { minZoom } : {}) };
      return this.http
         .get<Comment[]>('/api/comments/places', { params })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   /** The user's newest comments in which the AI pipeline found a place, at most `limit`; `minZoom` as above. */
   public getUserLocatedComments(userId: string, limit = 50, minZoom = 0): Observable<Comment[]> {
      const params = { limit, ...(minZoom > 0 ? { minZoom } : {}) };
      return this.http
         .get<Comment[]>(`/api/comments/by-user/${encodeURIComponent(userId)}/places`, { params })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getCommentsByIds(commentIds: string[]): Observable<Comment[]> {
      return this.http
         .post<Comment[]>('/api/comments/by-ids', { commentIds })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getCommentsForLabelUsersAndHour(
      label: string,
      date: number,
      forumId?: string,
   ): Observable<Comment[]> {
      const ianaTimeZoneId = this.timezoneService.resolveCurrentTimezone();
      const params = { ianaTimeZoneId } as any;
      if (forumId) {
         params.forumId = forumId;
      }
      return this.http
         .get<Comment[]>(`/api/heatmap/label/${label}/comments/${date}`, {
            params,
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getCommentsForSavedMedia(mediaName: string): Observable<Comment[]> {
      return this.http
         .get<Comment[]>(`/api/media/${mediaName}/comments`)
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   /**
    * Comments the user posted within one local hour. The backend works with whole UTC hours, so an hour of a time zone
    * with a fractional offset spans two requests, which are trimmed to the exact window and merged, newest first.
    */
   public getCommentsForUserAndHour(
      userId: string,
      hourStart: number,
      forumId?: string,
   ): Observable<Comment[]> {
      const hourMs = 3_600_000;
      const firstSlot = Math.floor(hourStart / hourMs);
      const lastSlot = Math.floor((hourStart + hourMs - 1) / hourMs);
      const requests: Observable<Comment[]>[] = [];

      for (let slot = firstSlot; slot <= lastSlot; slot++) {
         const slotStart = new Date(slot * hourMs);
         requests.push(
            this.http.get<Comment[]>(`/api/comments/by-user/${userId}/hour`, {
               params: {
                  date: slotStart.toISOString().slice(0, 10),
                  hour: slotStart.getUTCHours().toString(),
               },
            }),
         );
      }
      return forkJoin(requests).pipe(
         map((parts) => {
            const merged = parts.reverse().flat();
            const inWindow =
               requests.length === 1
                  ? merged
                  : merged.filter((comment) => {
                       const time = new Date(comment.commentBody.time).getTime();
                       return time >= hourStart && time < hourStart + hourMs;
                    });
            return forumId ? inWindow.filter((comment) => comment.forumId === forumId) : inWindow;
         }),
         defaultHttpErrorHandlingToastr(this.toastr),
      );
   }

   public getLastComments(seconds = 60): Observable<Comment[]> {
      return this.http
         .get<Comment[]>(`/api/comments/recent`, {
            params: { seconds: seconds.toString() },
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getLastCommentsByUser(userId: string): Observable<Comment[]> {
      return this.http
         .get<Comment[]>(`/api/comments/last-by-user/${userId}`, {})
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   /**
    * Streams the user's comments of the last `days` days (the backend clamps it to 1-30), newest first; pass the
    * `before` of the last received comment to continue after it.
    */
   public getLastCommentsByUserEventStream(
      userId: string,
      days: number,
      before?: string,
   ): Observable<Comment> {
      const params = new URLSearchParams({ days: days.toString() });
      if (before) {
         params.set('before', before);
      }
      return this.serverSentEvents.serverSendEventsFetch(
         `/api/comments/last-by-user-sse/${userId}?${params.toString()}`,
      );
   }

   /**
    * Word counts of the user's comments of the last `days` days. With `stem` the keys are Hungarian stems instead of
    * the written words.
    */
   public getWordCloudByUser(
      userId: string,
      days: number,
      stem: boolean,
   ): Observable<Record<string, number>> {
      return this.http.get<Record<string, number>>(`/api/comments/by-user/${userId}/word-cloud`, {
         params: { days: days.toString(), hungarianStem: stem.toString() },
      });
   }

   /**
    * The cloud of the last `days` days plus one diff per day the window can slide back, up to `maxOffsetDays`
    * (the most the API allows when null).
    */
   public getSlidingWordCloudByUser(
      userId: string,
      days: number,
      maxOffsetDays: number | null,
      stem: boolean,
   ): Observable<SlidingWordCloud> {
      const params: Record<string, string> = { days: days.toString(), hungarianStem: stem.toString() };
      if (maxOffsetDays !== null) {
         params['maxOffsetDays'] = maxOffsetDays.toString();
      }
      return this.http.get<SlidingWordCloud>(`/api/comments/by-user/${userId}/word-cloud/sliding`, { params });
   }

   public getLastRegorings(forumId: string, limit = 0, offset = 0): Observable<Comment[]> {
      return this.http
         .get<Comment[]>(
            '/api/comments/last-regorings',
            forumId !== 'all'
               ? {
                    params: {
                       forumId,
                       limit: limit.toString(),
                       offset: offset.toString(),
                       t: Date.now().toString(),
                    },
                 }
               : {
                    params: {
                       limit: limit.toString(),
                       offset: offset.toString(),
                       t: Date.now().toString(),
                    },
                 },
         )
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getLastRegoringsStream(forumId: string, limit = 0, offset = 0): Observable<Comment> {
      const params = new URLSearchParams({
         limit: limit.toString(),
         offset: offset.toString(),
         t: Date.now().toString(),
      });
      if (forumId !== 'all') {
         params.set('forumId', forumId);
      }
      return this.serverSentEvents.serverSendEventsFetch(
         `/api/comments/last-regorings/stream?${params.toString()}`,
      );
   }

   public getMostUpvotedComments(hours = 24, limit = 24): Observable<Comment[]> {
      return this.http
         .get<Comment[]>(`/api/votes/most-upvoted`, {
            params: { limit: limit.toString(), hours: hours.toString() },
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getPastes(): Observable<CommentWithPastes[]> {
      return this.http
         .get<CommentWithPastes[]>(`/api/comments/pastes`, {})
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   /**
    * Streams the comments matching the search, newest first; pass the `before` of the last received comment to
    * continue after it.
    */
   public searchCommentsV2EventStream(searchContext: CommentSearchContextData, before?: string): Observable<Comment> {
      return this.serverSentEvents.serverSendEventsFetch(this.searchV2Url(searchContext, before));
   }

   /** The same search over the regorings (`search-regorings-sse`); no criterion streams the newest of all forums. */
   public searchRegoringsEventStream(searchContext: CommentSearchContextData, before?: string): Observable<Comment> {
      return this.serverSentEvents.serverSendEventsFetch(this.searchV2Url(searchContext, before, REGORING_SEARCH));
   }

   /**
    * Why the server rejects the search, as its plain-text `400` reason; `null` when it does not (the stream is closed as
    * soon as the headers arrive). An `EventSource` cannot read the response of a failed request, so this asks again.
    */
   public async searchCommentsV2FailureReason(
      searchContext: CommentSearchContextData,
      endpoint: string = COMMENT_SEARCH,
   ): Promise<string | null> {
      const abort = new AbortController();
      try {
         const response = await fetch(this.searchV2Url(searchContext, undefined, endpoint), {
            signal: abort.signal,
            headers: { Accept: 'text/event-stream' },
         });
         if (response.status !== 400) return null;
         return (await response.text()).trim() || null;
      } catch {
         return null;
      } finally {
         abort.abort();
      }
   }

   // #endregion Public Methods (11)

   private searchV2Url(
      searchContext: CommentSearchContextData,
      before?: string,
      endpoint: string = COMMENT_SEARCH,
   ): string {
      const searchParams = new URLSearchParams();
      const query = searchContext.q ?? simpleQuery(searchContext.t, searchContext.op);
      if (query) {
         searchParams.append('query', JSON.stringify(query));
      }
      searchContext.u.filter(Boolean).forEach((userId) => searchParams.append('userIds', userId));
      searchContext.f.filter(Boolean).forEach((forumId) => searchParams.append('forumIds', forumId));
      searchParams.append('limit', searchContext.l.toString());
      if (before) {
         searchParams.append('before', before);
      }
      return `${endpoint}?${searchParams.toString()}`;
   }
}
