import { animate, style, transition, trigger } from "@angular/animations";
import { Component, OnDestroy, OnInit } from "@angular/core";
import * as signalR from "@aspnet/signalr";
import { ObservableComponent } from "@components-base/observable.component";
import { BackendService } from "@services/backend.service";
import { ToastrService } from "ngx-toastr";
import { Subject } from "rxjs";
import { distinctUntilChanged } from "rxjs/operators";
import { IComment, IVote } from "./../../interfaces";

@Component({
  selector: "regor-live-test",
  templateUrl: "./live-test.component.html",
  styleUrls: ["./live-test.component.scss"],
  animations: [
    trigger("fadeIn", [
      transition(":enter", [
        style({ opacity: "0" }),
        animate(".5s ease-out", style({ opacity: "1" }))
      ])
    ])
  ]
})
export class LiveTestComponent extends ObservableComponent
  implements OnInit, OnDestroy {
  private connection: signalR.HubConnection;
  private incomingComments = new Subject<IComment>();
  private incomingVotes = new Subject<IVote>();
  constructor(private toastrService: ToastrService) {
    super();
  }

  public comments: IComment[] = [];
  public votes: IVote[] = [];
  public async ngOnInit() {
    this.connection = new signalR.HubConnectionBuilder()
      .withUrl(BackendService.getRoute("/api/comment-events"))
      .build();
    await this.connection.start();
    this.toastrService.info("Csatlakoztatva", "Élő adatok");
    this.connection.on("Comment", (args) => {
      this.incomingComments.next(args);
    });
    this.connection.on("Vote", (args) => {
      this.incomingVotes.next(args);
    });
    const commentsSubscription = this.incomingComments
      .pipe(distinctUntilChanged())
      .subscribe((comment) => {
        this.comments.unshift(comment);
        if (this.comments.length === 100) {
          this.comments.pop();
        }
      });
    const votesSubscription = this.incomingVotes
    .pipe(distinctUntilChanged())
    .subscribe((vote) => {
      this.votes.unshift(vote);
      if (this.votes.length === 100) {
        this.votes.pop();
      }
    });
  this.addSubscription(commentsSubscription, votesSubscription);
  }

  public async ngOnDestroy() {
    await this.connection.stop();
    this.toastrService.info("Kapcsolat bontva", "Élő adatok");
  }
}
