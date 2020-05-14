import { Component, OnInit } from '@angular/core';
import { ObservableComponent } from '@components-base/observable.component';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { EssentialDataService } from '@services/data/essential-data.service';
import { LocalStorage } from 'ngx-webstorage';
import { Subject } from 'rxjs';
import { debounceTime } from 'rxjs/operators';

import { IComment, IThread } from './../../interfaces';
import { CommentDataService } from './../../services/data/comment-data.service';
import { ThreadDataService } from './../../services/data/thread-data.service';

@Component({
   selector: 'regor-main-screen',
   templateUrl: './main-screen.component.html',
   styleUrls: ['./main-screen.component.scss'],
})
export class MainScreenComponent extends ObservableComponent implements OnInit {
   public lastRegorings: IComment[] = [];
   public lastThreads: IThread[] = [];
   public regoringsMonitor = createMonitor();
   public threadsMonitor = createMonitor();
   public maxResults = 8;
   @LocalStorage()
   public hours!: number;
   public regorTokens: string[] = [];
   public hoursChanged = new Subject<number>();

   constructor(
      private commentsDataService: CommentDataService,
      private threadDataService: ThreadDataService,
      private essentialDataService: EssentialDataService
   ) {
      super();
   }

   public ngOnInit(): void {
      if (!this.hours) {
         this.hours = 24;
      }
      const hoursSubscription = this.hoursChanged.pipe(debounceTime(500)).subscribe((hours) => {
         this.hours = hours;
         this.loadThreads();
      });
      this.addSubscription(hoursSubscription);
      this.essentialDataService.getRegorTokens().subscribe((tokens) => (this.regorTokens = tokens));
      this.loadComments();
      this.loadThreads();
   }

   public loadComments() {
      this.commentsDataService
         .getLastRegorings('all', this.maxResults)
         .pipe(monitor(this.regoringsMonitor))
         .subscribe((regorings) => (this.lastRegorings = regorings));
   }

   public loadThreads() {
      this.threadDataService
         .getLastThreads(this.hours, this.maxResults)
         .pipe(monitor(this.threadsMonitor))
         .subscribe((threads) => (this.lastThreads = threads));
   }
}
