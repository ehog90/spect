import { Component, Input, OnInit } from "@angular/core";
import { BackendService } from '@services/backend.service';
import { GlyphService } from '@services/glyph.service';
import { StringService } from '@services/string.service';
import { UserManagementService } from '@services/user-management.service';
import { UserStatusService } from '@services/user-status.service';
import { find } from 'lodash';
import { map } from 'rxjs/operators';
import { IVote, IWatchedForum } from "./../../interfaces";

@Component({
  selector: "regor-vote-view",
  templateUrl: "./vote-view.component.html",
  styleUrls: ["./vote-view.component.scss"]
})
export class VoteViewComponent implements OnInit {
  @Input()
  public vote: IVote;
  public watchedForum: IWatchedForum;

  constructor(
    public backendService: BackendService,
    public glyphService: GlyphService,
    private userManagementService: UserManagementService,
    userStatusHelperService: UserStatusService,
    public stringService: StringService
  ) {}

  public ngOnInit() {
    this.backendService
    .getEssentialData()
    .pipe(
      map((x) =>
        find(x.watchedForums, (f) => f.disqusID === this.vote.forumId)
      )
    )
    .subscribe((x) => {
      this.watchedForum = x;
    });
  }
}
