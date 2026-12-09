import { Injectable, inject } from '@angular/core';
import { BackfillResult } from '@app/types/backfill.type';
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

   public backfillCommentsAsync(hours: number): Observable<BackfillResult> {
      return this.httpClient
         .get<BackfillResult>(`/api/backfill`, { params: { hours } })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }
}
