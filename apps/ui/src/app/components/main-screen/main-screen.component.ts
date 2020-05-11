import { Component, OnInit } from '@angular/core';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { EssentialDataService } from '@services/data/essential-data.service';

import { IComment, IThread } from './../../interfaces';
import { CommentDataService } from './../../services/data/comment-data.service';
import { ThreadDataService } from './../../services/data/thread-data.service';

@Component({
   selector: 'regor-main-screen',
   templateUrl: './main-screen.component.html',
   styleUrls: ['./main-screen.component.scss'],
})
export class MainScreenComponent implements OnInit {
   public lastRegorings: IComment[] = [];
   public lastThreads: IThread[] = [];
   public regoringsMonitor = createMonitor();
   public threadsMonitor = createMonitor();
   public maxResults = 8;
   public regorTokens: string[] = [];

   constructor(
      private commentsDataService: CommentDataService,
      private threadDataService: ThreadDataService,
      private essentialDataService: EssentialDataService
   ) {}

   public ngOnInit(): void {
      this.essentialDataService.getRegorTokens().subscribe((tokens) => (this.regorTokens = tokens));
      this.commentsDataService
         .getLastRegorings('all', this.maxResults)
         .pipe(monitor(this.regoringsMonitor))
         .subscribe((regorings) => (this.lastRegorings = regorings));

      this.threadDataService
         .getLastThreads(24, this.maxResults)
         .pipe(monitor(this.threadsMonitor))
         .subscribe((threads) => (this.lastThreads = threads));
   }
}
