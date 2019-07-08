import { animate, style, transition, trigger } from '@angular/animations';
import { Component, OnInit } from "@angular/core";
import * as signalR from "@aspnet/signalr";
import { BackendService } from "@services/backend.service";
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
export class LiveTestComponent implements OnInit {
  private connection: signalR.HubConnection;
  constructor() {}

  public comments: IComment[] = [];

  public async ngOnInit() {
    this.connection = new signalR.HubConnectionBuilder()
      .withUrl(BackendService.getRoute("/api/comment-events"))
      .build();
    await this.connection.start();
    this.connection.on("Comment", (args) => {
      console.log(args);
      this.comments.unshift(args);
    });
  }
}
