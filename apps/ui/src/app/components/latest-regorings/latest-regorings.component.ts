import { AfterViewInit, Component, ViewChild } from "@angular/core";
import { Router } from '@angular/router';
import { ForumSelectorComponent } from "../forum-selector/forum-selector.component";
import { ObservableComponent } from './../../components-base/observable.component';

@Component({
  selector: "regor-latest-regorings",
  templateUrl: "./latest-regorings.component.html",
  styleUrls: ["./latest-regorings.component.scss"]
})
export class LatestRegoringsComponent {

  @ViewChild('forumSelector')
  public forumSelector: ForumSelectorComponent;

  constructor(private router: Router) {
  }

  public forumSelectionChanged(forumId: string) {
    this.router.navigate(['latest', forumId]);
  }
}
