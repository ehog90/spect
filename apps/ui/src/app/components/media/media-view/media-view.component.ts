import { Component, OnInit } from "@angular/core";
import { ActivatedRoute } from "@angular/router";
import { tileStaggeringAnimations } from "../../../constants";
import { maybe } from "../../../maybe";
import { ObservableComponent } from "./../../../components-base/observable.component";

type PicturesToDisplay = "ALL" | "GIF" | "STILL";

@Component({
  selector: "regor-media-view",
  templateUrl: "./media-view.component.html",
  styleUrls: ["./media-view.component.scss"],
  animations: [tileStaggeringAnimations]
})
export class MediaViewComponent extends ObservableComponent implements OnInit {
  public userId!: string;

  constructor(
    private activatedRoute: ActivatedRoute,
  ) {
    super();
  }

  public ngOnInit() {
    const routeSubscription = this.activatedRoute.params.subscribe((x) => {
      maybe(x.userId).do(
        (userId) => (this.userId = userId === "all" ? null : userId)
      );
    });
    this.addSubscription(routeSubscription);
  }
}
