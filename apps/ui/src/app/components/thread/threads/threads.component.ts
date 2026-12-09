import { Component, OnInit, computed, inject, signal } from '@angular/core';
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
      <header class="th-hero">
         <div class="th-hero-text">
            <h2 class="th-title">Thread-ek</h2>
            <p class="th-subtitle">{{ subtitle() }}</p>
         </div>
         <output class="th-count" aria-label="Megjelenített thread-ek">{{ lastThreads().length }}</output>
      </header>

      <div class="th-layout">
         <div class="th-panel" role="search" aria-label="Thread keresése">
            <section class="th-block">
               <div class="th-block-head">
                  <h3 class="th-block-title"><fa-icon icon="search" />Keresés</h3>
               </div>
               <regor-ui-thread-search
                  [limit]="threadLimit()"
                  (resultsChanged)="onSearchResults($event)"
                  (loadingChange)="onSearchLoading($event)"
               />
               <p class="th-hint">Üres mezőnél a legutóbbi thread-ek látszanak.</p>
            </section>

            <section class="th-block">
               <div class="th-block-head">
                  <h3 class="th-block-title"><fa-icon icon="ruler" />Találatok száma</h3>
                  <output class="th-value">{{ shownLimit() }}</output>
               </div>
               <regor-range-selector
                  [min]="5"
                  [max]="50"
                  [step]="1"
                  [throttling]="150"
                  [value]="threadLimit()"
                  ariaLabel="Találatok száma"
                  (rangeChangedDirty)="limitDraft.set($event)"
                  (valueChange)="setThreadLimit($event)"
               />
            </section>

            <div class="th-progress" [class.th-progress-active]="busy()" aria-hidden="true"></div>
         </div>

         <section class="th-results" [class.th-results-busy]="busy() && !searchActive()" aria-live="polite">
            @for (thread of lastThreads(); track thread.threadId) {
               <regor-thread-result [thread]="thread" />
            } @empty {
               @if (busy()) {
                  <div class="th-skeletons" aria-hidden="true">
                     @for (n of skeletonRows; track n) {
                        <div class="th-skeleton"></div>
                     }
                  </div>
               } @else {
                  <div class="th-empty">
                     <fa-icon class="th-empty-icon" [icon]="['fas', searchActive() ? 'frown' : 'comments']" />
                     <p class="th-empty-title">
                        {{ searchActive() ? 'Nincs találat' : 'Nincs megjeleníthető thread' }}
                     </p>
                     <p class="th-empty-text">
                        {{
                           searchActive()
                              ? 'Próbálj másik kifejezést, vagy növeld a találatok számát.'
                              : 'Az elmúlt időszakban nem volt aktív thread.'
                        }}
                     </p>
                  </div>
               }
            }
         </section>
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
   public readonly skeletonRows = [0, 1, 2];
   public streamMonitor = createMonitorSignal();
   public threadLimit = this.store.selectSignal(SettingsState.getThreadSearchLimit);

   /** Slider value while dragging, so the label follows the thumb before it is committed. */
   public readonly limitDraft = signal<number | null>(null);
   public readonly shownLimit = computed(() => this.limitDraft() ?? this.threadLimit());

   /** True while the list shows search results rather than the latest threads. */
   public readonly searchActive = signal(false);
   public readonly searchLoading = signal(false);
   public readonly busy = computed(() => this.searchLoading() || this.streamMonitor().isActive);
   public readonly subtitle = computed(() =>
      this.searchActive() ? 'Keresési találatok' : 'A legutóbbi 24 óra aktív thread-jei',
   );

   constructor() {}

   public setThreadLimit(limit: number) {
      this.limitDraft.set(null);
      this.store.dispatch(new SetThreadSearchLimit(limit));
   }

   public onSearchLoading(loading: boolean) {
      this.searchLoading.set(loading);
      if (loading) {
         this.cancelLastThreads();
      }
   }

   public onSearchResults(threads: Thread[] | null) {
      this.cancelLastThreads();
      this.searchActive.set(threads !== null);
      if (threads) {
         this.lastThreads.set(threads);
      } else {
         this.loadLastThreads();
      }
   }

   public ngOnInit() {
      this.loadLastThreads();
   }

   // The in-flight request is replaced by a newer one (or no longer needed), so stop it.
   private cancelLastThreads() {
      this.lastThreadsSub?.unsubscribe();
      this.lastThreadsSub = undefined;
      this.streamMonitor.setInactive();
   }

   private loadLastThreads() {
      this.lastThreadsSub = this.threadDataService
         .getLastThreads()
         .pipe(monitorSignal(this.streamMonitor), untilDestroyed(this))
         .subscribe((t) => this.lastThreads.set(t));
   }
}
