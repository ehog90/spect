import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { ICommentSearchContext } from '@app/entities/comment-search-context';
import { IComment, ICommentWithPastes } from '@app/interfaces';
import { defaultHttpErrorHandlingToastr } from '@rx/toastr-http-error-handler';
import { ServerSentEventsService } from '@services/server-sent-events.service';
import { TimezoneService } from '@services/timezone.service';
import { ToastrService } from 'ngx-toastr';
import { Observable } from 'rxjs';

@Injectable({
   providedIn: 'root',
})
export class CommentDataService {
   private http = inject(HttpClient);
   private serverSentEvents = inject(ServerSentEventsService);
   private timezoneService = inject(TimezoneService);
   private toastr = inject(ToastrService);

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (11)

   public getCommentById(commentId: string): Observable<IComment> {
      return this.http
         .get<IComment>(`/api/comments/${commentId}`)
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getCommentsForLabelUsersAndHour(
      label: string,
      date: number,
      forumId?: string,
   ): Observable<IComment[]> {
      const ianaTimeZoneId = this.timezoneService.resolveCurrentTimezone();
      const params = { ianaTimeZoneId } as any;
      if (forumId) {
         params.forumId = forumId;
      }
      return this.http
         .get<IComment[]>(`/api/heatmap/label/${label}/comments/${date}`, {
            params,
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getCommentsForSavedMedia(mediaName: string): Observable<IComment[]> {
      return this.http
         .get<IComment[]>(`/api/media/${mediaName}/comments`)
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getCommentsForUserAndHour(userId: string, date: number, forumId?: string): Observable<IComment[]> {
      const ianaTimeZoneId = this.timezoneService.resolveCurrentTimezone();
      const params = { ianaTimeZoneId } as any;
      if (forumId) {
         params.forumId = forumId;
      }
      return this.http
         .get<IComment[]>(`/api/heatmap/user/${userId}/comments/${date}`, {
            params,
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getLastComments(seconds = 60): Observable<IComment[]> {
      return this.http
         .get<IComment[]>(`/api/comments/recent`, {
            params: { seconds: seconds.toString() },
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getLastCommentsByUser(userId: string): Observable<IComment[]> {
      return this.http
         .get<IComment[]>(`/api/comments/last-by-user/${userId}`, {})
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getLastCommentsByUserEventStream(userId: string, limit = 100): Observable<IComment> {
      return this.serverSentEvents.serverSendEventsFetch(
         `/api/comments/last-by-user-sse/${userId}?limit=${limit}`,
      );
   }

   public getLastRegorings(forumId: string, limit = 0, offset = 0): Observable<IComment[]> {
      return this.http
         .get<IComment[]>(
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

   public getLastRegoringsStream(forumId: string, limit = 0, offset = 0): Observable<IComment> {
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

   public getMostUpvotedComments(hours = 24, limit = 24): Observable<IComment[]> {
      return this.http
         .get<IComment[]>(`/api/votes/most-upvoted`, {
            params: { limit: limit.toString(), hours: hours.toString() },
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getPastes(): Observable<ICommentWithPastes[]> {
      return this.http
         .get<ICommentWithPastes[]>(`/api/comments/pastes`, {})
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public searchCommentsV2EventStream(searchContext: ICommentSearchContext): Observable<IComment> {
      const searchParams = new URLSearchParams();
      searchContext.t.forEach((text) => searchParams.append('texts', text));
      searchContext.u.forEach((userId) => searchParams.append('userIds', userId));
      searchContext.f.forEach((forumId) => searchParams.append('forumIds', forumId));
      searchParams.append('limit', searchContext.l.toString());
      searchParams.append('offset', searchContext.o.toString());
      return this.serverSentEvents.serverSendEventsFetch(
         `/api/comments/search-v2-sse/${searchContext.op}?${searchParams.toString()}`,
      );
   }

   // #endregion Public Methods (11)
}
