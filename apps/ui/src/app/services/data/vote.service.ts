import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { IForumVoteRelations, IUserVoteSummary, IVotesForComment } from '@app/interfaces';
import { defaultHttpErrorHandlingToastr } from '@rx/toastr-http-error-handler';
import { ToastService } from '@services/toast.service';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

@Injectable({
   providedIn: 'root',
})
export class VoteService {
   private http = inject(HttpClient);
   private toastr = inject(ToastService);

   constructor() {}

   public getVotesForComment(commentDisqusId: string): Observable<IVotesForComment | null> {
      return this.http
         .get<IVotesForComment>(`/api/votes/${commentDisqusId}`, {
            observe: 'response',
         })
         .pipe(
            map((r) => (r.status === 204 ? null : r.body)),
            defaultHttpErrorHandlingToastr(this.toastr),
         );
   }

   public getUserVoteSummary(userId: string, daysBack = 7): Observable<IUserVoteSummary> {
      return this.http
         .get<IUserVoteSummary>('/api/votes/user-summary', {
            params: {
               userId,
               daysBack,
            } as any,
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getForumVoteRelations(forumId: string, daysBack = 7): Observable<IForumVoteRelations> {
      return this.http
         .get<IForumVoteRelations>('/api/votes/forum-relations', {
            params: {
               forumId,
               daysBack,
            } as any,
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }
}
