import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { IWatchRule } from '@app/interfaces';
import { defaultHttpErrorHandlingToastr } from '@rx/toastr-http-error-handler';
import { ToastrService } from 'ngx-toastr';
import { Observable } from 'rxjs';

@Injectable({
   providedIn: 'root',
})
export class WatchRuleDataService {
   // #region Constructors (1)

   constructor(private http: HttpClient, private toastr: ToastrService) {}

   // #endregion Constructors (1)

   // #region Public Methods (2)

   public addOrUpdateWatchRule(watchRule: IWatchRule): Observable<any> {
      return this.http
         .post<any>(`/api/watch-rules`, watchRule)
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public deleteWatchRule(slug: string): Observable<any> {
      return this.http
         .delete<any>(`/api/watch-rules`, {
            params: { slug },
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   // #endregion Public Methods (2)
}
