import { Component, OnInit } from '@angular/core';
import { IVoteEntry } from '@app/interfaces';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { VoteService } from '@services/data/vote.service';

@Component({
   selector: 'regor-comment-vote-view',
   templateUrl: './comment-vote-view.component.html',
   styleUrls: ['./comment-vote-view.component.scss'],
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
         .subscribe((result) => {
            for (const vote in result?.votes) {
               if (result?.votes.votes[vote]) {
                  const voteEntry = { userDisqusId: vote, vote: result?.votes[vote] };
                  if (result?.votes.votes[vote].vote === 1) {
                     this.upVotes.push(voteEntry);
                  } else if (result?.votes.votes[vote].vote === -1) {
                     this.downVotes.push(voteEntry);
                  }
               }
            }
         });
   }
}
