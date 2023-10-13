import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { IThread } from '@app/interfaces';
import { WithDispose } from '@app/mixins/with-dispose';
import { ThreadDataService } from '@services/data/thread-data.service';
import { TypeaheadMatch } from 'ngx-bootstrap/typeahead';
import { Observable, Subject, debounceTime, switchMap } from 'rxjs';
import { StreamMonitor, createMonitor, monitor } from 'rxjs-stream-monitor';
import { Mixin } from 'ts-mixer';

@Component({
   selector: 'regor-thread-search-typeahead',
   templateUrl: './thread-search-typeahead.component.html',
   styleUrls: ['./thread-search-typeahead.component.scss'],
})
export class ThreadSearchTypeaheadComponent extends Mixin(WithDispose) implements OnInit {
   // #region Properties (3)

   public search$ = new Subject<string>();

   @Input() public placeholder = 'Thread keresése';
   @Input() public limit = 10;
   public searchString = '';
   @Output() public resultsFetched = new EventEmitter<IThread[]>();
   @Input() monitor: StreamMonitor;

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor(private threadDataService: ThreadDataService) {
      super();
   }

   // #endregion Constructors (1)

   // #region Public Methods (3)

   public ngOnInit() {
      this.search$
         .pipe(
            debounceTime(500),
            this.addAsDisposable(),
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
