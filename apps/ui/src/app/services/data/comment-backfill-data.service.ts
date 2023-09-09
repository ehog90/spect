import { Injectable } from '@angular/core';
import { IBackfillResult } from '@app/interfaces';
import { HttpClient } from '@angular/common/http';
import { defaultHttpErrorHandlingToastr } from '@rx/toastr-http-error-handler';
import { ToastrService } from 'ngx-toastr';
import { Observable } from 'rxjs';

@Injectable({
   providedIn: 'root',
})
export class CommentBackfillDataService {
   constructor(
      private readonly httpClient: HttpClient,
      private readonly toastr: ToastrService,
   ) {}

   public backfillCommentsAsync(hours: number): Observable<IBackfillResult> {
      return this.httpClient
         .get<IBackfillResult>(`/microservice/comment-broker-backfill`, { params: { hours } })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }
}
