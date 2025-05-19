import { Component, Input, OnInit, inject, input, model, output } from '@angular/core';
import { IThread } from '@app/interfaces';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { ThreadDataService } from '@services/data/thread-data.service';
import { Subject, debounceTime, switchMap } from 'rxjs';
import { MonitorSignal, StreamMonitor, monitorSignal } from 'rxjs-stream-monitor';
import { NgClass } from '@angular/common';
import { LoadingDecoratorComponent } from '../../loading-decorator/loading-decorator.component';

@Component({
   selector: 'regor-thread-search-typeahead',
   template: `
      <div>
         <div class="input-group spect-input">
            <input
               #input
               type="text"
               class="form-control form-control-lg empty spect-input"
               (keyup)="search(input.value)"
               [ngClass]="{ empty: true }"
               [placeholder]="placeholder"
            />
         </div>
         <div class="mt-2 mb-2">
            <regor-loading-decorator [streamMonitor]="monitor()()" />
         </div>
      </div>
   `,
   styleUrls: ['./thread-search-typeahead.component.scss'],
   imports: [NgClass, LoadingDecoratorComponent],
})
@UntilDestroy()
export class ThreadSearchTypeaheadComponent implements OnInit {
   private threadDataService = inject(ThreadDataService);

   // #region Properties (3)

   public search$ = new Subject<string>();

   @Input() public placeholder = 'Thread keresése';
   @Input() public limit = 10;
   public searchString = '';
   // #endregion Public Methods (3)
   public resultsFetched = output<IThread[]>();
   monitor = input.required<MonitorSignal>();

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (3)

   public ngOnInit() {
      this.search$
         .pipe(
            debounceTime(500),
            untilDestroyed(this),
            switchMap((s) =>
               this.threadDataService.searchThread(s, this.limit).pipe(monitorSignal(this.monitor())),
            ),
         )
         .subscribe((threads) => {
            this.resultsFetched.emit(threads);
         });
   }

   public search(value: string) {
      this.search$.next(value);
   }

   // #endregion Public Methods (3)
}
