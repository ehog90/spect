import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { defaultHttpErrorHandlingToastr } from '@rx/toastr-http-error-handler';
import { ToastrService } from 'ngx-toastr';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import { IComment, IUserActivity, IUserForumActivity } from '../interfaces';
import { TimezoneService } from './timezone.service';

declare const window: Window;

@Injectable()
export class BackendService {
   private http = inject(HttpClient);
   private timezoneService = inject(TimezoneService);
   private toastr = inject(ToastrService);

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (7)

   public downloadFiles(userId: string): void {
      window.open(
         (environment.production ? 'https://regospect.ehog.hu' : '') + `/api/comment-dump/user/${userId}`,
      );
   }

   public getAggregatedHeatmapForLabel(label: string): Observable<IUserActivity> {
      const ianaTimeZoneId = this.timezoneService.resolveCurrentTimezone();
      return this.http
         .get<IUserActivity>(`/api/heatmap/label/${label}`, {
            params: { ianaTimeZoneId },
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getBulkUserForumActivity(userIds: string[]): Observable<IUserForumActivity[]> {
      return this.http
         .post<IUserForumActivity[]>(`/api/users/bulk-fetch-activities`, {
            userIds,
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getUserActivityForHeatmap(userId: string): Observable<IUserActivity> {
      const ianaTimeZoneId = this.timezoneService.resolveCurrentTimezone();
      return this.http
         .get<IUserActivity>(`/api/heatmap/user/${userId}`, {
            params: { ianaTimeZoneId },
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getWatchedUserComments(id: string, limit = 0, offset = 0): Observable<IComment[]> {
      return this.http
         .get<IComment[]>(`/api/watched-user-comments/${id}`, {
            params: {
               limit: limit + '',
               offset: offset + '',
            },
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   // #endregion Public Methods (7)
}
