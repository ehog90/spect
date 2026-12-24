import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { DisqusBlockType, RecentUserActivity, User } from '@app/types/user.type';
import { defaultHttpErrorHandlingToastr } from '@rx/toastr-http-error-handler';
import { ServerSentEventsService } from '@services/server-sent-events.service';
import { TimezoneService } from '@services/timezone.service';
import { ToastService } from '@services/toast.service';
import { map, Observable } from 'rxjs';

/** The user-worker's moderation endpoints answer with the stored field names (`names`, `cn`), not as a `User`. */
type UserWorkerUser = Omit<User, 'lastKnownNames' | 'customName'> & {
   names?: { d?: string; u?: string };
   cn?: string;
};

const fromUserWorker = ({ names, cn, ...user }: UserWorkerUser): User => ({
   ...user,
   lastKnownNames: { displayName: names?.d ?? '', userName: names?.u ?? '' },
   customName: cn ?? null,
});

@Injectable({
   providedIn: 'root',
})
export class UserDataService {
   private http = inject(HttpClient);
   private serverSentEvents = inject(ServerSentEventsService);
   private timezoneService = inject(TimezoneService);
   private toastr = inject(ToastService);

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)
   // #region Public Methods (16)

   public addCustomNameToUser(userId: string, customName: string): Observable<User> {
      return this.http
         .put<UserWorkerUser>(`/api/user-data/users/${userId}/custom-name`, {}, { params: { customName } })
         .pipe(map(fromUserWorker), defaultHttpErrorHandlingToastr(this.toastr));
   }

   public addOtherNameToUser(userId: string, name: string): Observable<User> {
      return this.http
         .put<UserWorkerUser>(`/api/user-data/users/${userId}/other-names`, { name })
         .pipe(map(fromUserWorker), defaultHttpErrorHandlingToastr(this.toastr));
   }

   public removeOtherNameFromUser(userId: string, name: string): Observable<User> {
      return this.http
         .delete<UserWorkerUser>(`/api/user-data/users/${userId}/other-names`, { params: { name } })
         .pipe(map(fromUserWorker), defaultHttpErrorHandlingToastr(this.toastr));
   }

   public addLabelToUser(userId: string, label: string): Observable<User> {
      return this.http
         .put<UserWorkerUser>(`/api/user-data/users/${userId}/label`, {}, { params: { label } })
         .pipe(map(fromUserWorker), defaultHttpErrorHandlingToastr(this.toastr));
   }

   public blockUser(userId: string): Observable<User> {
      return this.http.put<UserWorkerUser>(`/api/user-data/users/${userId}/block`, {}).pipe(map(fromUserWorker));
   }

   public setDisqusBlock(userId: string, type: DisqusBlockType): Observable<User> {
      return this.http
         .put<UserWorkerUser>(`/api/user-data/users/${userId}/disqus-block`, {}, { params: { type } })
         .pipe(map(fromUserWorker));
   }

   public getUserData(
      userId: string,
      includeHourlyStat = false,
      includeForumActivity = false,
      includeBenchmarkHistory = false,
   ): Observable<User> {
      const ianaTimeZoneId = this.timezoneService.resolveCurrentTimezone();
      return this.http.get<User>(`/api/users/${userId}`, {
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
   ): Observable<User[]> {
      return this.http
         .get<UserWorkerUser[]>(`/api/user-data/users/labels/${label}`, {
            params: {
               excludedUserId,
               includeHourlyStat,
               includeForumActivity,
               includeBenchmarkHistory,
            } as any,
         })
         .pipe(
            map((users) => users.map(fromUserWorker)),
            defaultHttpErrorHandlingToastr(this.toastr),
         );
   }

   public removeCustomNameFromUser(userId: string): Observable<User> {
      return this.http
         .delete<UserWorkerUser>(`/api/user-data/users/${userId}/custom-name`)
         .pipe(map(fromUserWorker), defaultHttpErrorHandlingToastr(this.toastr));
   }

   public removeLabelFromUser(userId: string): Observable<User> {
      return this.http
         .delete<UserWorkerUser>(`/api/user-data/users/${userId}/label`)
         .pipe(map(fromUserWorker), defaultHttpErrorHandlingToastr(this.toastr));
   }

   public searchUser(keyword: string, limit = 100): Observable<User[]> {
      return this.http
         .get<User[]>('/api/users/search-users', {
            params: {
               keyword,
               limit,
            } as any,
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getRecentUserActivity(forumId: string | null, limit: number): Observable<RecentUserActivity[]> {
      const params: Record<string, string> = { limit: limit.toString() };
      if (forumId) params['forumId'] = forumId;
      return this.http
         .get<RecentUserActivity[]>(`/api/users/recent-user-activity`, { params })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getBulkUserInfo(userIds: string[]): Observable<User[]> {
      return this.http
         .post<User[]>(`/api/user-data/user`, {
            userIds,
         })
         .pipe(
            defaultHttpErrorHandlingToastr(this.toastr)
         );
   }

   public searchUserCache(keyword: string, limit = 100): Observable<User[]> {
      return this.http
         .get<User[]>('/api/user-data/search', {
            params: {
               keyword,
               limit,
            } as any,
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public unblockUser(userId: string): Observable<User> {
      return this.http.delete<UserWorkerUser>(`/api/user-data/users/${userId}/unblock`).pipe(map(fromUserWorker));
   }

   public removeDisqusBlock(userId: string): Observable<User> {
      return this.http
         .delete<UserWorkerUser>(`/api/user-data/users/${userId}/disqus-block`)
         .pipe(map(fromUserWorker));
   }

   public unwatchUser(userId: string): Observable<User> {
      return this.http.delete<User>(`/api/users/${userId}/unwatch`);
   }

   public watchUser(userId: string): Observable<User> {
      return this.http.put<User>(`/api/users/${userId}/watch`, {});
   }

   // The API forwards these two to the user-worker and passes its answer through.
   public flagbotUser(userId: string): Observable<User> {
      return this.http.put<UserWorkerUser>(`/api/users/${userId}/flagbot`, {}).pipe(map(fromUserWorker));
   }

   public unflagbotUser(userId: string): Observable<User> {
      return this.http.delete<UserWorkerUser>(`/api/users/${userId}/unflagbot`).pipe(map(fromUserWorker));
   }

   // #endregion Public Methods (16)
}
