import { Component, OnInit } from '@angular/core';
import { WithDispose } from '@app/mixins/with-dispose';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { EssentialDataService } from '@services/data/essential-data.service';
import { LocalStorage } from 'ngx-webstorage';
import { Mixin } from 'ts-mixer';

import { IComment, IThread } from './../../interfaces';
import { CommentDataService } from './../../services/data/comment-data.service';
import { ThreadDataService } from './../../services/data/thread-data.service';

@Component({
   selector: 'regor-main-screen',
   templateUrl: './main-screen.component.html',
   styleUrls: ['./main-screen.component.scss'],
})
export class MainScreenComponent extends Mixin(WithDispose) implements OnInit {
   public lastRegorings: IComment[] = [];
   public lastThreads: IThread[] = [];
   public regoringsMonitor = createMonitor();
   public threadsMonitor = createMonitor();
   public maxResults = 8;
   @LocalStorage()
   public hours!: number;
   public regorTokens: string[] = [];
   @LocalStorage()
   public isEnabledForToday = false;

   public get todayHour() {
      return new Date().getHours() + 1;
   }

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
      if (this.isEnabledForToday) {
         this.hours = this.todayHour;
      }
      this.essentialDataService
         .getRegorTokens()
         .subscribe((tokens) => (this.regorTokens = tokens.map((t) => t.token)));
      this.loadComments();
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

   public enableTodayThreads() {
      this.isEnabledForToday = true;
      this.hours = this.todayHour;
   }
}
