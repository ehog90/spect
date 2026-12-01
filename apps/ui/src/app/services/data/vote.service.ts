import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { VotesTimeline } from '@app/types/timeline.type';
import {
   ForumVoteRelations,
   UserVoteBalance,
   UserVoteBalanceQuery,
   UserVotes,
   UserVotesQuery,
   UserVotesReceived,
   UserVotesReceivedQuery,
   UserVoteSummary,
   VotesForComment,
} from '@app/types/vote.type';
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

   public getVotesForComment(commentDisqusId: string): Observable<VotesForComment | null> {
      return this.http
         .get<VotesForComment>(`/api/votes/${commentDisqusId}`, {
            observe: 'response',
         })
         .pipe(
            map((r) => (r.status === 204 ? null : r.body)),
            defaultHttpErrorHandlingToastr(this.toastr),
         );
   }

   public getUserVoteSummary(userId: string, daysBack = 7): Observable<UserVoteSummary> {
      return this.http
         .get<UserVoteSummary>('/api/votes/user-summary', {
            params: {
               userId,
               daysBack,
            } as any,
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getForumVoteRelations(forumId: string, daysBack = 7): Observable<ForumVoteRelations> {
      return this.http
         .get<ForumVoteRelations>('/api/votes/forum-relations', {
            params: {
               forumId,
               daysBack,
            } as any,
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   /**
    * Recent votes + comments merged into one time-ascending stream for the
    * replay view. Omit `forumId` to merge all forums; `minutes` is the trailing
    * window size (default 24h). The whole window comes back in one response.
    */
   public getVotesTimeline(forumId: string | undefined, minutes = 1440): Observable<VotesTimeline> {
      const params: Record<string, string | number> = { minutes };
      if (forumId) {
         params['forumId'] = forumId;
      }
      return this.http
         .get<VotesTimeline>('/api/votes/timeline', { params: params as any })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   /**
    * What a user voted on in a window of comment post times: statistics and the newest voted comments. Errors are
    * left to the caller, as the chat card shows them inline.
    */
   public getUserVotes(query: UserVotesQuery): Observable<UserVotes> {
      return this.http.get<UserVotes>('/api/votes/user-votes', { params: { ...query } });
   }

   /** The votes a user's comments received in a window of their post time. Errors are left to the caller. */
   public getUserVotesReceived(query: UserVotesReceivedQuery): Observable<UserVotesReceived> {
      return this.http.get<UserVotesReceived>('/api/votes/user-votes-received', { params: { ...query } });
   }

   /** The votes a user gave and got in a window, side by side. Errors are left to the caller. */
   public getUserVoteBalance(query: UserVoteBalanceQuery): Observable<UserVoteBalance> {
      return this.http.get<UserVoteBalance>('/api/votes/user-vote-balance', { params: { ...query } });
   }
}
