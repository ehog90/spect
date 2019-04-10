import { Component, OnInit } from "@angular/core";
import { IComment } from "@app/interfaces";
import { ObservableComponent } from "@components-base/observable.component";
import { BackendService } from "@services/backend.service";
import { take as lodashTake } from "lodash";
import { timer } from "rxjs";
import { flatMap, take } from "rxjs/operators";

@Component({
  selector: "regor-live-comments",
  templateUrl: "./live-comments.component.html",
  styleUrls: ["./live-comments.component.scss"]
})
export class LiveCommentsComponent extends ObservableComponent
  implements OnInit {
  private _liveComments: IComment[] = [];
  private maxLength = 500;
  private schedulingPeriod = 5000;
  public remainingTime = 0;

  public get liveComments() {
    return this._liveComments;
  }

  public set liveComments(value: IComment[]) {
    this._liveComments.unshift(...value);
    if (this.liveComments.length > this.maxLength) {
      this._liveComments = lodashTake(this.liveComments, this.maxLength);
    }
  }

  constructor(private backendService: BackendService) {
    super();
  }

  public ngOnInit() {
    this.backendService
      .getLastComments(60)
      .subscribe((x) => this.onCommentsReceived(x));

    const subscription = timer(this.schedulingPeriod, this.schedulingPeriod)
      .pipe(flatMap(() => this.backendService.getLastComments(20)))
      .subscribe((x) => this.onCommentsReceived(x));
    this.addSubscription(subscription);
  }

  private onCommentsReceived(comments: IComment[]) {
    this.liveComments = comments;
    timer(0, 1000)
      .pipe(take(this.schedulingPeriod / 1000))
      .subscribe((x) => {
        this.remainingTime = this.schedulingPeriod / 1000 - x;
        console.log(this.remainingTime);
      });
  }
}
