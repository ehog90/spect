import { Injectable, inject } from '@angular/core';
import { IBackfillResult } from '@app/interfaces';
import { HttpClient } from '@angular/common/http';
import { defaultHttpErrorHandlingToastr } from '@rx/toastr-http-error-handler';
import { ToastService } from '@services/toast.service';
import { Observable } from 'rxjs';

@Injectable({
   providedIn: 'root',
})
export class CommentBackfillDataService {
   private readonly httpClient = inject(HttpClient);
   private readonly toastr = inject(ToastService);

   constructor() {}

   public backfillCommentsAsync(hours: number): Observable<IBackfillResult> {
      return this.httpClient
         .get<IBackfillResult>(`/api/backfill`, { params: { hours } })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }
}
