import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { WatchedForum } from '@app/types/forum.type';
import { defaultHttpErrorHandlingToastr } from '@rx/toastr-http-error-handler';
import { ToastService } from '@services/toast.service';
import { Observable } from 'rxjs';

import { EssentialDataService } from './essential-data.service';

@Injectable({
   providedIn: 'root',
})
export class WatchedForumDataService {
   private http = inject(HttpClient);
   private essentialDataService = inject(EssentialDataService);
   private toastr = inject(ToastService);

   // #region Constructors (1)

   constructor() {}

   public activateWatchedForum(forumId: string): Observable<any> {
      this.essentialDataService.invalidateEssentialData();
      return this.http
         .put<any>(`/api/watched-forums/${forumId}/activation`, {})
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public deactivateWatchedForum(forumId: string): Observable<any> {
      this.essentialDataService.invalidateEssentialData();
      return this.http
         .delete<any>(`/api/watched-forums/${forumId}/activation`)
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public setGeolocatable(forumId: string, geolocatable: boolean): Observable<any> {
      this.essentialDataService.invalidateEssentialData();
      const url = `/api/watched-forums/${forumId}/geolocation`;
      return (geolocatable ? this.http.put<any>(url, {}) : this.http.delete<any>(url)).pipe(
         defaultHttpErrorHandlingToastr(this.toastr),
      );
   }

   public deleteWatchedForum(forumId: string): Observable<any> {
      this.essentialDataService.invalidateEssentialData();
      return this.http
         .delete<any>(`/api/watched-forums/${forumId}`)
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public putWatchedForum(watchedForum: WatchedForum): Observable<WatchedForum> {
      this.essentialDataService.invalidateEssentialData();
      return this.http
         .put<WatchedForum>(`/api/watched-forums`, watchedForum)
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   // #endregion Constructors (1)
}
