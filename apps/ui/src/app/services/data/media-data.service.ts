import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { IMedia } from '@app/interfaces';
import { defaultHttpErrorHandlingToastr } from '@rx/toastr-http-error-handler';
import replace from 'lodash/replace';
import { ToastrService } from 'ngx-toastr';
import { Observable } from 'rxjs';

export type ImageKind = 'ALL' | 'STATIC' | 'ANIMATED';

@Injectable({
   providedIn: 'root',
})
export class MediaDataService {
   constructor(
      private http: HttpClient,
      private toastr: ToastrService,
   ) {}
   public getSavedMediaByUserId(
      userId: string,
      imageKind: ImageKind,
      forumId: string,
      limit: number,
      offset: number,
   ): Observable<IMedia[]> {
      return this.http
         .get<IMedia[]>(`/api/media/by-user/${userId}`, {
            params: {
               limit: limit.toString(),
               offset: offset.toString(),
               imageKind,
               forumId,
            },
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getSavedMediaLastDay(
      imageKind: ImageKind,
      forumId: string,
      limit: number,
      offset: number,
   ): Observable<IMedia[]> {
      return this.http
         .get<IMedia[]>(`/api/media/all/last-day`, {
            params: {
               limit: limit.toString(),
               offset: offset.toString(),
               imageKind,
               forumId,
            },
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public bulkDeleteMedia(mediaNames: string[]): Observable<any> {
      return this.http
         .post<any>(`/api/media/bulk-delete`, { mediaNames })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getSavedMediaSrc({ version, path, name }: IMedia, isThumb = false): string {
      if (!version) {
         return `/spect-media/${isThumb ? 'thumbnails' : 'full-images'}/${name}${isThumb ? '.jpg' : ''}`;
      } else {
         // windows workaround
         const cleanPath = replace(path, /\\/g, '/');
         return `/spect-media/${isThumb ? 'thumbnails' : 'full-images'}/${cleanPath}`;
      }
   }
}
