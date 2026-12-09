import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { defaultHttpErrorHandlingToastr } from '@rx/toastr-http-error-handler';
import { ToastService } from '@services/toast.service';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import { Comment } from '@app/types/comment.type';
import { UserActivity, UserForumActivity } from '@app/types/user.type';
import { TimezoneService } from './timezone.service';

declare const window: Window;

@Injectable()
export class BackendService {
   private http = inject(HttpClient);
   private timezoneService = inject(TimezoneService);
   private toastr = inject(ToastService);

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (7)

   public downloadFiles(userId: string): void {
      window.open(
         (environment.production ? 'https://regospect.ehog.hu' : '') + `/api/comment-dump/user/${userId}`,
      );
   }

   public getAggregatedHeatmapForLabel(label: string): Observable<UserActivity> {
      const ianaTimeZoneId = this.timezoneService.resolveCurrentTimezone();
      return this.http
         .get<UserActivity>(`/api/heatmap/label/${label}`, {
            params: { ianaTimeZoneId },
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getBulkUserForumActivity(userIds: string[]): Observable<UserForumActivity[]> {
      return this.http
         .post<UserForumActivity[]>(`/api/users/bulk-fetch-activities`, {
            userIds,
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getUserActivityForHeatmap(userId: string): Observable<UserActivity> {
      const ianaTimeZoneId = this.timezoneService.resolveCurrentTimezone();
      return this.http
         .get<UserActivity>(`/api/heatmap/user/${userId}`, {
            params: { ianaTimeZoneId },
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getWatchedUserComments(id: string, limit = 0, offset = 0): Observable<Comment[]> {
      return this.http
         .get<Comment[]>(`/api/watched-user-comments/${id}`, {
            params: {
               limit: limit + '',
               offset: offset + '',
            },
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   // #endregion Public Methods (7)
}
