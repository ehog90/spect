import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { IComment, ICommentWithPastes } from '@app/interfaces';
import { CommentsDataSource } from '@app/types';
import { defaultHttpErrorHandlingToastr } from '@rx/toastr-http-error-handler';
import { ServerSentEventsService } from '@services/server-sent-events.service';
import { TimezoneService } from '@services/timezone.service';
import { ToastrService } from 'ngx-toastr';
import { Observable } from 'rxjs';

@Injectable({
   providedIn: 'root',
})
export class CommentDataService {
   // #region Constructors (1)

   constructor(
      private http: HttpClient,
      private serverSentEvents: ServerSentEventsService,
      private timezoneService: TimezoneService,
      private toastr: ToastrService
   ) {}

   // #endregion Constructors (1)

   // #region Public Methods (9)

   public getCommentsForLabelUsersAndHour(
      label: string,
      date: number,
      forumId?: string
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

   public getCommentsForWatchRule(slug: string): Observable<IComment[]> {
      return this.http
         .get<IComment[]>(`/api/comments/by-watch-rule/${slug}`)
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getLastComments(seconds: number = 60): Observable<IComment[]> {
      return this.http
         .get<IComment[]>(`/api/comments/recent`, {
            params: { seconds: seconds.toString() },
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getCommentById(commentId: string): Observable<IComment> {
      return this.http
         .get<IComment>(`/api/comments/${commentId}`)
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getMostUpvotedComments(hours: number = 24, limit: number = 24): Observable<IComment[]> {
      return this.http
         .get<IComment[]>(`/api/votes/most-upvoted`, {
            params: { limit: limit.toString(), hours: hours.toString() },
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getLastRegorings(forumId: string, limit: number = 0, offset: number = 0): Observable<IComment[]> {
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
                 }
         )
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getPastes(): Observable<ICommentWithPastes[]> {
      return this.http
         .get<ICommentWithPastes[]>(`/api/comments/pastes`, {})
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public searchComments(
      where: CommentsDataSource,
      searchString: string,
      from: Date | null = null,
      to: Date | null = null
   ): Observable<IComment[]> {
      const params: any = { searchString };
      if (from && to) {
         params.from = from.toDateString();
         params.to = to.toDateString();
      }
      return this.http
         .get<IComment[]>(`/api/comments/search/${where}`, {
            params,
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
         `/api/comments/last-by-user-sse/${userId}?limit=${limit}`
      );
   }

   public searchCommentsV2EventStream(
      userIds: string[],
      forumIds: string[],
      texts: string[],
      contains: 'AND' | 'OR' = 'AND',
      limit: number = 100,
      offset: number = 0
   ): Observable<IComment> {
      const searchParams = new URLSearchParams();
      texts.forEach((text) => searchParams.append('texts', text));
      userIds.forEach((userId) => searchParams.append('userIds', userId));
      forumIds.forEach((forumId) => searchParams.append('forumIds', forumId));
      searchParams.append('limit', limit.toString());
      searchParams.append('offset', offset.toString());
      return this.serverSentEvents.serverSendEventsFetch(
         `/api/comments/search-v2-sse/${contains}?${searchParams.toString()}`
      );
   }

   // #endregion Public Methods (9)
}
