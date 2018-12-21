import { OnDestroy } from '@angular/core';
import { Subscription } from 'rxjs';

export class ObservableComponent implements OnDestroy {
  private subscriptions: Subscription[] = [];

  public addSubscription(...subscriptions: Subscription[]) {
    subscriptions.forEach((s) => this.subscriptions.push(s));
  }

  public ngOnDestroy(): void {
    this.subscriptions.forEach((s) => s.unsubscribe());
  }
}
