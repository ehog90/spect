import { Component, OnInit, inject } from '@angular/core';
import { IThread } from '@app/interfaces';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { ThreadDataService } from '@services/data/thread-data.service';
import { createMonitor, monitor } from 'rxjs-stream-monitor';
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
         ></regor-thread-search-typeahead>
      </div>
      <div class="row">
         @for (thread of lastThreads; track thread) {
            <div class="col-12">
               <regor-thread-result [thread]="thread"></regor-thread-result>
            </div>
         }
      </div>
   `,
   styleUrls: ['./threads.component.scss'],
   standalone: true,
   imports: [ThreadSearchTypeaheadComponent, ThreadResultComponent],
})
@UntilDestroy()
export class ThreadsComponent implements OnInit {
   private threadDataService = inject(ThreadDataService);

   // #region Properties (2)

   public lastThreads: IThread[] = [];
   public streamMonitor = createMonitor();

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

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
         .pipe(monitor(this.streamMonitor), untilDestroyed(this))
         .subscribe((t) => (this.lastThreads = t));
   }

   // #endregion Public Methods (2)
}
