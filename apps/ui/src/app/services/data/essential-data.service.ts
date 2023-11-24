import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { IEssentialData } from '@app/interfaces';
import { defaultHttpErrorHandlingToastr } from '@rx/toastr-http-error-handler';
import { ToastrService } from 'ngx-toastr';
import { Observable } from 'rxjs';
import { map, shareReplay } from 'rxjs/operators';

import { IMentionToken, IWatchedForum } from './../../interfaces';

@Injectable({
   providedIn: 'root',
})
export class EssentialDataService {
   // #region Properties (2)

   private essentialData: Observable<IEssentialData> | null;

   // #endregion Properties (2)

   // #region Constructors (1)

   constructor(
      private http: HttpClient,
      private toastr: ToastrService,
   ) {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public invalidateEssentialData() {
      this.essentialData = null;
   }

   public getEssentialData(): Observable<IEssentialData> {
      if (!this.essentialData) {
         this.essentialData = this.http
            .get<IEssentialData>(`/api/essential/all`)
            .pipe(defaultHttpErrorHandlingToastr(this.toastr))
            .pipe(shareReplay(1));
      }
      return this.essentialData;
   }

   public forceGetEssentialData(): Observable<IEssentialData> {
      this.essentialData = this.http
         .get<IEssentialData>(`/api/essential/all`)
         .pipe(defaultHttpErrorHandlingToastr(this.toastr))
         .pipe(shareReplay(1));
      return this.essentialData;
   }

   public getWatchedForums(): Observable<IWatchedForum[]> {
      return this.getEssentialData().pipe(map((essentialData) => essentialData.watchedForums));
   }

   public getForumInfo(forumId: string): Observable<IWatchedForum | null> {
      return this.getWatchedForums().pipe(
         map((forums) => forums?.find((forum) => forumId === forum.disqusID) ?? null),
      );
   }

   public getRegorTokens(): Observable<IMentionToken[]> {
      return this.getEssentialData().pipe(map((essentialData) => essentialData.regorTokens));
   }

   public getRegorAllTokens(): Observable<IMentionToken[]> {
      return this.getEssentialData().pipe(map((essentialData) => essentialData.regorAllTokens));
   }

   // #endregion Public Methods (1)
}
