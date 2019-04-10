import { Component, Input, OnInit } from "@angular/core";
import { ICommentWithPastes } from "@app/interfaces";
import { maybe } from "@app/maybe/maybe";
import { accordionAnimations } from "@constants/animations";


@Component({
  selector: "regor-paste-view",
  templateUrl: "./paste-view.component.html",
  styleUrls: ["./paste-view.component.scss"],
  animations: accordionAnimations(500)
})
export class PasteViewComponent implements OnInit {
  @Input()
  public paste: ICommentWithPastes;
  public pastesVisible = false;
  public get avgSimilarity() {
    return maybe(this.paste)
      .map((p) => p.similarComments)
      .map((c) => c.reduce((curr, prev) => curr += prev.similarity, 0) / c.length).orElse(0);
  }
  public ngOnInit(): void {}
}
