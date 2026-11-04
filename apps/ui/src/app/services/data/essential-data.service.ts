import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { EssentialData } from '@app/types/search.type';
import { defaultHttpErrorHandlingToastr } from '@rx/toastr-http-error-handler';
import { ToastService } from '@services/toast.service';
import { Observable } from 'rxjs';
import { map, shareReplay } from 'rxjs/operators';

import { WatchedForum } from '@app/types/forum.type';
import { MentionToken } from '@app/types/search.type';

@Injectable({
   providedIn: 'root',
})
export class EssentialDataService {
   private http = inject(HttpClient);
   private toastr = inject(ToastService);

   // #region Properties (2)

   private essentialData: Observable<EssentialData> | null;

   // #endregion Properties (2)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public invalidateEssentialData() {
      this.essentialData = null;
   }

   public getEssentialData(): Observable<EssentialData> {
      if (!this.essentialData) {
         this.essentialData = this.http
            .get<EssentialData>(`/api/essential/all`)
            .pipe(defaultHttpErrorHandlingToastr(this.toastr))
            .pipe(shareReplay(1));
      }
      return this.essentialData;
   }

   public forceGetEssentialData(): Observable<EssentialData> {
      this.essentialData = this.http
         .get<EssentialData>(`/api/essential/all`)
         .pipe(defaultHttpErrorHandlingToastr(this.toastr))
         .pipe(shareReplay(1));
      return this.essentialData;
   }

   public getWatchedForums(): Observable<WatchedForum[]> {
      return this.getEssentialData().pipe(map((essentialData) => essentialData.watchedForums));
   }

   public getForumInfo(forumId: string): Observable<WatchedForum | null> {
      return this.getWatchedForums().pipe(
         map((forums) => forums?.find((forum) => forumId === forum.disqusID) ?? null),
      );
   }

   public getRegorTokens(): Observable<MentionToken[]> {
      return this.getEssentialData().pipe(map((essentialData) => essentialData.regorTokens));
   }

   public getRegorAllTokens(): Observable<MentionToken[]> {
      return this.getEssentialData().pipe(map((essentialData) => essentialData.regorAllTokens));
   }

   // #endregion Public Methods (1)
}
