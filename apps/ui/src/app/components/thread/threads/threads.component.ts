import { Component, OnInit, inject } from '@angular/core';
import { IThread } from '@app/interfaces';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { ThreadDataService } from '@services/data/thread-data.service';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { ThreadSearchTypeaheadComponent } from '../thread-search-typeahead/thread-search-typeahead.component';
import { ThreadResultComponent } from '../thread-result/thread-result.component';
@Component({
   selector: 'regor-threads',
   template: `
      <h2 class="text-primary">Thread-ek</h2>
      <div class="mb-2">
         <regor-thread-search-typeahead
            (resultsFetched)="onThreadsResult($event)"
            [monitor]="streamMonitor"
         />
      </div>
      <div class="flex flex-wrap -mx-3">
         @for (thread of lastThreads; track thread) {
            <div class="w-full px-3">
               <regor-thread-result [thread]="thread" />
            </div>
         }
      </div>
   `,
   styleUrls: ['./threads.component.scss'],
   imports: [ThreadSearchTypeaheadComponent, ThreadResultComponent],
})
@UntilDestroy()
export class ThreadsComponent implements OnInit {
   private threadDataService = inject(ThreadDataService);

   // #region Properties (2)

   public lastThreads: IThread[] = [];
   public streamMonitor = createMonitorSignal();

   // #endregion Properties (2)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (2)

   public onThreadsResult(threads: IThread[]) {
      this.lastThreads = threads;
   }

   public ngOnInit() {
      this.threadDataService
         .getLastThreads()
         .pipe(monitorSignal(this.streamMonitor), untilDestroyed(this))
         .subscribe((t) => (this.lastThreads = t));
   }

   // #endregion Public Methods (2)
}
