import { OnDestroy } from '@angular/core';
import { Subscription } from 'rxjs';

// TODO: Add Angular decorator.
export class ObservableComponent implements OnDestroy {
   // #region Properties (1)

   private subscriptions: Subscription[] = [];

   // #endregion Properties (1)

   // #region Public Methods (2)

   public addSubscription(...subscriptions: Subscription[]) {
      subscriptions.forEach((s) => this.subscriptions.push(s));
   }

   public ngOnDestroy(): void {
      this.subscriptions.forEach((s) => s?.unsubscribe());
   }

   // #endregion Public Methods (2)
}
