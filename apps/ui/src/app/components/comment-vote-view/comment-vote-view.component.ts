import { Component, OnInit } from '@angular/core';
import { IVoteEntry } from '@app/interfaces';
import { maybe } from '@maybe/maybe';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { VoteService } from '@services/data/vote.service';

@Component({
   selector: 'regor-comment-vote-view',
   templateUrl: './comment-vote-view.component.html',
   styleUrls: ['./comment-vote-view.component.scss']
})
export class CommentVoteViewComponent implements OnInit {
   public commentDisqusId: string;
   public streamMonitor = createMonitor();

   public upVotes: { userDisqusId: string; vote: IVoteEntry }[] = [];
   public downVotes: { userDisqusId: string; vote: IVoteEntry }[] = [];

   constructor(private voteService: VoteService) {}

   public ngOnInit() {
      this.upVotes = [];
      this.downVotes = [];
      this.voteService
         .getVotesForComment(this.commentDisqusId)
         .pipe(monitor(this.streamMonitor))
         .subscribe(result => {
            maybe(result).do(r => {
               for (const vote in r.votes) {
                  if (r.votes[vote]) {
                     const voteEntry = { userDisqusId: vote, vote: r.votes[vote] };
                     if (r.votes[vote].vote === 1) {
                        this.upVotes.push(voteEntry);
                     } else if (r.votes[vote].vote === -1) {
                        this.downVotes.push(voteEntry);
                     }
                  }
               }
            });
         });
   }
}
