import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { IThread } from '@app/interfaces';
import { WithDispose } from '@app/mixins/with-dispose';
import { ThreadDataService } from '@services/data/thread-data.service';
import { createMonitor, monitor } from 'rxjs-stream-monitor';
import { Mixin } from 'ts-mixer';

import { GlyphService } from './../../../services/glyph.service';

@Component({
   selector: 'regor-threads',
   templateUrl: './threads.component.html',
   styleUrls: ['./threads.component.scss'],
})
export class ThreadsComponent extends Mixin(WithDispose) implements OnInit {
   // #region Properties (2)

   public lastThreads: IThread[] = [];
   public streamMonitor = createMonitor();

   // #endregion Properties (2)

   // #region Constructors (1)

   constructor(
      private router: Router,
      private threadDataService: ThreadDataService,
      public glyphService: GlyphService
   ) {
      super();
   }

   // #endregion Constructors (1)

   // #region Public Methods (2)

   public navigateToThread(thread: IThread) {
      this.router.navigate(['thread-view'], {
         queryParams: { threadId: thread.threadId },
      });
   }

   public ngOnInit() {
      this.threadDataService
         .getLastThreads()
         .pipe(monitor(this.streamMonitor), this.addAsDisposable())
         .subscribe((t) => (this.lastThreads = t));
   }

   // #endregion Public Methods (2)
}
