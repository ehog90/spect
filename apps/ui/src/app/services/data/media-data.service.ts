import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { IMedia } from '@app/interfaces';
import { defaultHttpErrorHandlingToastr } from '@rx/toastr-http-error-handler';
import { ToastrService } from 'ngx-toastr';
import { Observable } from 'rxjs';
import { ServerSentEventsService } from '@services/server-sent-events.service';
import { environment } from '../../../environments/environment';

export type ImageKind = 'ALL' | 'STATIC' | 'ANIMATED';

@Injectable({
   providedIn: 'root',
})
export class MediaDataService {
   private http = inject(HttpClient);
   private toastr = inject(ToastrService);
   private serverSentEvents = inject(ServerSentEventsService);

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

   public getSavedMediaByUserIdStream(
      userId: string,
      imageKind: ImageKind,
      forumId: string,
      limit: number,
      offset: number,
   ): Observable<IMedia> {
      const params = new URLSearchParams({
         limit: limit.toString(),
         offset: offset.toString(),
         imageKind,
         forumId,
      });
      return this.serverSentEvents.serverSendEventsFetch(
         `/api/media/by-user/${userId}/stream?${params.toString()}`,
      );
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

   public getSavedMediaLastDayStream(
      imageKind: ImageKind,
      forumId: string,
      limit: number,
      offset: number,
   ): Observable<IMedia> {
      const params = new URLSearchParams({
         limit: limit.toString(),
         offset: offset.toString(),
         imageKind,
         forumId,
      });
      return this.serverSentEvents.serverSendEventsFetch(
         `/api/media/all/last-day/stream?${params.toString()}`,
      );
   }

   public bulkDeleteMedia(mediaNames: string[]): Observable<unknown> {
      return this.http
         .post<unknown>(`/api/media/bulk-delete`, { mediaNames })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getSavedMediaSrc(media: IMedia, isThumb = false): string {
      const baseUrl = environment.mediaBaseUrl;
      if (!media.version || !media.path) {
         return `${baseUrl}/spect-media/${isThumb ? 'thumbnails' : 'full-images'}/${media.name}${isThumb ? '.jpg' : ''}`;
      } else {
         const cleanPath = media?.path.replace(/\\/g, '/');
         return `${baseUrl}/spect-media/${isThumb ? 'thumbnails' : 'full-images'}/${cleanPath}`;
      }
   }
}
