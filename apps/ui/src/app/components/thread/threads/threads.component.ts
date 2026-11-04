import { Component, OnInit, inject, signal } from '@angular/core';
import { Thread } from '@app/types/thread.type';
import { SetThreadSearchLimit } from '@app/store/settings/settings.actions';
import { SettingsState } from '@app/store/settings/settings.state';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { Store } from '@ngxs/store';
import { ThreadDataService } from '@services/data/thread-data.service';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { ThreadResultComponent } from '../thread-result/thread-result.component';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { UiThreadSearchComponent } from '../../ui/search/ui-thread-search.component';
import { RangeSelectorComponent } from '../../range-selector/range-selector.component';
import { Subscription } from 'rxjs';
@Component({
   selector: 'regor-threads',
   template: `
      <h2 class="th-title">Thread-ek</h2>
      <section class="th-section">
         <h5 class="th-section-title"><fa-icon icon="list" />Keresés</h5>
         <regor-ui-thread-search [limit]="threadLimit()" (resultsChanged)="onSearchResults($event)" />
         <div class="th-limit">
            <regor-range-selector
               [min]="5"
               [max]="50"
               [step]="5"
               [throttling]="0"
               [value]="threadLimit()"
               (valueChange)="setThreadLimit($event)"
               [textTemplateStable]="textTemplateStable"
               [textTemplateDirty]="textTemplateDirty"
            />
            <ng-template let-value #textTemplateStable>
               <span class="text-primary"
                  >Találatok száma: <b>{{ value }}</b></span
               >
            </ng-template>
            <ng-template let-dirtyValue #textTemplateDirty>
               <span class="text-secondary"
                  >Találatok száma: <b>{{ dirtyValue }}</b></span
               >
            </ng-template>
         </div>
      </section>
      <div class="th-results">
         @for (thread of lastThreads(); track thread) {
            <regor-thread-result [thread]="thread" />
         }
      </div>
   `,
   styleUrls: ['./threads.component.scss'],
   imports: [ThreadResultComponent, FaIconComponent, UiThreadSearchComponent, RangeSelectorComponent],
})
@UntilDestroy()
export class ThreadsComponent implements OnInit {
   private threadDataService = inject(ThreadDataService);
   private store = inject(Store);
   private lastThreadsSub?: Subscription;

   public readonly lastThreads = signal<Thread[]>([]);
   public streamMonitor = createMonitorSignal();
   public threadLimit = this.store.selectSignal(SettingsState.getThreadSearchLimit);

   constructor() {}

   public setThreadLimit(limit: number) {
      this.store.dispatch(new SetThreadSearchLimit(limit));
   }

   public onSearchResults(threads: Thread[] | null) {
      this.lastThreadsSub?.unsubscribe();
      if (threads) {
         this.lastThreads.set(threads);
      } else {
         this.loadLastThreads();
      }
   }

   public ngOnInit() {
      this.loadLastThreads();
   }

   private loadLastThreads() {
      this.lastThreadsSub = this.threadDataService
         .getLastThreads()
         .pipe(monitorSignal(this.streamMonitor), untilDestroyed(this))
         .subscribe((t) => this.lastThreads.set(t));
   }
}
