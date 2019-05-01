import { Component, OnInit } from "@angular/core";
import * as signalR from "@aspnet/signalr";
import { BackendService } from "@services/backend.service";

@Component({
  selector: "regor-live-test",
  templateUrl: "./live-test.component.html",
  styleUrls: ["./live-test.component.scss"]
})
export class LiveTestComponent implements OnInit {
  private connection: signalR.HubConnection;
  constructor() {}

  public async ngOnInit() {
    this.connection = new signalR.HubConnectionBuilder()
      .withUrl(BackendService.getRoute("/api/comment-events"))
      .build();
    await this.connection.start();
    await this.connection.send("newMessage", "test1");
    this.connection.on("newMessage", (args) => {
      console.log(args);
    });
  }
}
