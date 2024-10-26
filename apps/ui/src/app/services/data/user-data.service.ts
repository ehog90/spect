import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { IRecentUserActivity, IUser } from '@app/interfaces';
import { defaultHttpErrorHandlingToastr } from '@rx/toastr-http-error-handler';
import { ServerSentEventsService } from '@services/server-sent-events.service';
import { TimezoneService } from '@services/timezone.service';
import { ToastrService } from 'ngx-toastr';
import { Observable } from 'rxjs';

@Injectable({
   providedIn: 'root',
})
export class UserDataService {
   private http = inject(HttpClient);
   private serverSentEvents = inject(ServerSentEventsService);
   private timezoneService = inject(TimezoneService);
   private toastr = inject(ToastrService);

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)
   // #region Public Methods (16)

   public addCustomNameToUser(userId: string, customName: string): Observable<IUser> {
      return this.http
         .put<IUser>(`/api/users/${userId}/custom-name`, {}, { params: { customName } })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public addLabelToUser(userId: string, label: string): Observable<IUser> {
      return this.http
         .put<IUser>(`/api/users/${userId}/label`, {}, { params: { label } })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public blockUser(userId: string): Observable<IUser> {
      return this.http.put<IUser>(`/api/users/${userId}/block`, {});
   }

   public blockUserDisqus(userId: string): Observable<IUser> {
      return this.http.post<IUser>(`/api/direct-disqus/forum/blocking/${userId}`, {});
   }

   public getBulkUserInfo(userIds: string[]): Observable<IUser[]> {
      return this.http
         .post<IUser[]>(`/api/users/bulk-find-users`, {
            userIds,
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getBulkUserInfoAsync(userIds: string[]): Observable<IUser> {
      const searchParams = new URLSearchParams();
      userIds.forEach((u) => searchParams.append('u', u));
      return this.serverSentEvents.serverSendEventsFetch(
         `/api/users/bulk-find-users-sse?${searchParams.toString()}`,
      );
   }

   public getRecentUserActivity(): Observable<IRecentUserActivity[]> {
      return this.http
         .get<IRecentUserActivity[]>(`/api/users/recent-user-activity`)
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getUserData(
      userId: string,
      includeHourlyStat = false,
      includeForumActivity = false,
      includeBenchmarkHistory = false,
   ): Observable<IUser> {
      const ianaTimeZoneId = this.timezoneService.resolveCurrentTimezone();
      return this.http.get<IUser>(`/api/users/${userId}`, {
         params: {
            includeHourlyStat,
            includeForumActivity,
            includeBenchmarkHistory,
            ianaTimeZoneId,
         } as any,
      });
   }

   public getUsersUnderLabel(
      label: string,
      excludedUserId: string | null = null,
      includeHourlyStat = false,
      includeForumActivity = false,
      includeBenchmarkHistory = false,
   ): Observable<IUser[]> {
      return this.http
         .get<IUser[]>(`/api/users/labels/${label}/`, {
            params: {
               excludedUserId,
               includeHourlyStat,
               includeForumActivity,
               includeBenchmarkHistory,
            } as any,
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public removeCustomNameFromUser(userId: string): Observable<IUser> {
      return this.http
         .delete<IUser>(`/api/users/${userId}/custom-name`)
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public removeLabelFromUser(userId: string): Observable<IUser> {
      return this.http
         .delete<IUser>(`/api/users/${userId}/label`)
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public searchUser(keyword: string, limit = 100): Observable<IUser[]> {
      return this.http
         .get<IUser[]>('/api/users/search-users', {
            params: {
               keyword,
               limit,
            } as any,
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public searchUserCache(keyword: string, limit = 100): Observable<IUser[]> {
      return this.http
         .get<IUser[]>('/api/users/search-users-cache', {
            params: {
               keyword,
               limit,
            } as any,
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public unblockUser(userId: string): Observable<IUser> {
      return this.http.delete<IUser>(`/api/users/${userId}/unblock`, {});
   }

   public unblockUserDisqus(userId: string): Observable<IUser> {
      return this.http.delete<IUser>(`/api/direct-disqus/forum/blocking/${userId}`, {});
   }

   public unwatchUser(userId: string): Observable<IUser> {
      return this.http.delete<IUser>(`/api/users/${userId}/unwatch`);
   }

   public watchUser(userId: string): Observable<IUser> {
      return this.http.put<IUser>(`/api/users/${userId}/watch`, {});
   }

   public flagbotUser(userId: string): Observable<IUser> {
      return this.http.put<IUser>(`/api/users/${userId}/flagbot`, {});
   }

   public unflagbotUser(userId: string): Observable<IUser> {
      return this.http.delete<IUser>(`/api/users/${userId}/unflagbot`, {});
   }

   // #endregion Public Methods (16)
}
