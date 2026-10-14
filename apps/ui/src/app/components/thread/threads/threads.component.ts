import { Component, OnInit, inject } from '@angular/core';
import { IThread } from '@app/interfaces';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { ThreadDataService } from '@services/data/thread-data.service';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { ThreadResultComponent } from '../thread-result/thread-result.component';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { UiThreadSearchComponent } from '../../ui/search/ui-thread-search.component';
@Component({
   selector: 'regor-threads',
   template: `
      <h2 class="th-title">Thread-ek</h2>
      <section class="th-section">
         <h5 class="th-section-title"><fa-icon icon="list" />Keresés</h5>
         <regor-ui-thread-search (threadSelected)="onThreadSelected($event)" />
      </section>
      <div class="th-results">
         @for (thread of lastThreads; track thread) {
            <regor-thread-result [thread]="thread" />
         }
      </div>
   `,
   styleUrls: ['./threads.component.scss'],
   imports: [ThreadResultComponent, FaIconComponent, UiThreadSearchComponent],
})
@UntilDestroy()
export class ThreadsComponent implements OnInit {
   private threadDataService = inject(ThreadDataService);

   public lastThreads: IThread[] = [];
   public streamMonitor = createMonitorSignal();

   constructor() {}

   public onThreadSelected(thread: IThread) {
      this.lastThreads = [thread];
   }

   public ngOnInit() {
      this.threadDataService
         .getLastThreads()
         .pipe(monitorSignal(this.streamMonitor), untilDestroyed(this))
         .subscribe((t) => (this.lastThreads = t));
   }
}
