import { animate, style, transition, trigger } from '@angular/animations';
import { Component, OnDestroy, OnInit } from "@angular/core";
import * as signalR from "@aspnet/signalr";
import { ObservableComponent } from '@components-base/observable.component';
import { BackendService } from "@services/backend.service";
import { Subject } from 'rxjs';
import { distinctUntilChanged } from 'rxjs/operators';
import { IComment } from "./../../interfaces";

@Component({
  selector: "regor-live-test",
  templateUrl: "./live-test.component.html",
  styleUrls: ["./live-test.component.scss"],
  animations: [
    trigger('fadeIn', [
      transition(':enter', [
        style({ opacity: '0' }),
        animate('.5s ease-out', style({ opacity: '1' })),
      ]),
    ]),
  ]
})
export class LiveTestComponent extends ObservableComponent implements OnInit, OnDestroy {
  private connection: signalR.HubConnection;
  private incomingComments = new Subject<IComment>();
  constructor() {
    super();
  }

  public comments: IComment[] = [];

  public async ngOnInit() {
    this.connection = new signalR.HubConnectionBuilder()
      .withUrl(BackendService.getRoute("/api/comment-events"))
      .build();
    await this.connection.start();
    this.connection.on("Comment", (args) => {
      this.incomingComments.next(args);
    });
    const commentsSubscription = this.incomingComments
    .pipe(distinctUntilChanged())
    .subscribe(comment => {
        this.comments.unshift(comment);
        if (this.comments.length ===  100) {
          this.comments.pop();
        }
    });
    this.addSubscription(commentsSubscription);
  }

  public async ngOnDestroy() {
    await this.connection.stop();
   }
}

