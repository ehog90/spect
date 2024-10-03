import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { IThread } from '@app/interfaces';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { ThreadDataService } from '@services/data/thread-data.service';
import { Subject, debounceTime, switchMap } from 'rxjs';
import { StreamMonitor, monitor } from 'rxjs-stream-monitor';
import { NgClass } from '@angular/common';
import { LoadingDecoratorComponent } from '../../loading-decorator/loading-decorator.component';

@Component({
   selector: 'regor-thread-search-typeahead',
   templateUrl: './thread-search-typeahead.component.html',
   styleUrls: ['./thread-search-typeahead.component.scss'],
   standalone: true,
   imports: [NgClass, LoadingDecoratorComponent],
})
@UntilDestroy()
export class ThreadSearchTypeaheadComponent implements OnInit {
   // #region Properties (3)

   public search$ = new Subject<string>();

   @Input() public placeholder = 'Thread keresése';
   @Input() public limit = 10;
   public searchString = '';
   @Output() public resultsFetched = new EventEmitter<IThread[]>();
   @Input() monitor: StreamMonitor;

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor(private threadDataService: ThreadDataService) {}

   // #endregion Constructors (1)

   // #region Public Methods (3)

   public ngOnInit() {
      this.search$
         .pipe(
            debounceTime(500),
            untilDestroyed(this),
            switchMap((s) => this.threadDataService.searchThread(s, this.limit).pipe(monitor(this.monitor))),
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
