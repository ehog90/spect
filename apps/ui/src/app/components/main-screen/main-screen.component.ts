import { Component, OnInit } from '@angular/core';
import { WithDispose } from '@app/mixins/with-dispose';
import { EssentialDataService } from '@services/data/essential-data.service';
import { LocalStorage } from 'ngx-webstorage';
import { Observable, Subject } from 'rxjs';
import { createMonitor, monitor } from 'rxjs-stream-monitor';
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

   public targetElement: Element;

   @LocalStorage()
   public maxResults!: number;
   @LocalStorage()
   public hours!: number;
   public regorTokens: string[] = [];
   @LocalStorage()
   public enabledForToday;

   public get threadsDataSource(): Observable<IThread[]> {
      return this.enabledForToday
         ? this.threadDataService.getThreadsForToday(this.maxResults)
         : this.threadDataService.getLastThreads(this.hours, this.maxResults);
   }

   constructor(
      private commentsDataService: CommentDataService,
      private threadDataService: ThreadDataService,
      private essentialDataService: EssentialDataService,
   ) {
      super();
   }

   public ngOnInit(): void {
      this.targetElement = document.querySelector('html');

      if (!this.hours) {
         this.hours = 24;
      }
      if (!this.maxResults) {
         this.maxResults = 8;
      }
      this.essentialDataService
         .getRegorTokens()
         .subscribe((tokens) => (this.regorTokens = tokens.map((t) => t.token)));
      this.loadComments();
   }

   public refresh(event: Subject<unknown>) {
      this.loadComments();
      this.loadThreads();
      event.next({});
   }

   public loadComments() {
      this.commentsDataService
         .getLastRegorings('all', this.maxResults)
         .pipe(monitor(this.regoringsMonitor))
         .subscribe((regorings) => (this.lastRegorings = regorings));
   }

   public loadThreads() {
      this.threadsDataSource
         .pipe(monitor(this.threadsMonitor))
         .subscribe((threads) => (this.lastThreads = threads));
   }

   private toggleToday() {
      this.enabledForToday = !this.enabledForToday;
   }

   public toggleTodayThreads() {
      this.toggleToday();
      this.loadThreads();
   }
}
