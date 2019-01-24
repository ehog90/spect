import { Component, OnDestroy, OnInit } from "@angular/core";
import { ActivatedRoute, Router } from "@angular/router";
import { BsModalService } from "ngx-bootstrap";
import { ToastrService } from 'ngx-toastr';
import { forkJoin } from "rxjs";
import { concatMap } from "rxjs/operators";

import { IComment, IUser, IWatchedForum } from "../../../interfaces";
import { maybe } from "../../../maybe";
import { createMonitor, monitor } from "../../../rx-extensions";
import {
  BackendService,
  LocalPersistenceService,
  UserManagementService
} from "../../../services";
import { CommentResultDialogComponent } from "../../comment-result-dialog/comment-result-dialog.component";

@Component({
  selector: "regor-user-file",
  templateUrl: "./user-file.component.html",
  styleUrls: ["./user-file.component.scss"]
})
export class UserFileComponent implements OnInit, OnDestroy {
  public userStatus: IUser | null;
  public userId: string;
  public comments: IComment[] | null = null;
  public profilesUnderLabel: IUser[] | null = null;
  public forumData: { [key: string]: IWatchedForum } = {};
  public mainStreamMonitor = createMonitor();
  public commentStreamMonitor = createMonitor();
  public labelStreamMonitor = createMonitor();
  public offset = 0;
  public limit = 0;
  public hasMoreResults = false;
  public idVisible = false;

  constructor(
    private userManagementService: UserManagementService,
    private backendService: BackendService,
    private activatedRoute: ActivatedRoute,
    private bsModalService: BsModalService,
    private router: Router,
    private toastrService: ToastrService,
    private localPersistenceService: LocalPersistenceService
  ) {
    this.activatedRoute.params.subscribe((params) => {
      if (params["userId"]) {
        this.userId = params["userId"];
        this.init();
      }
    });
  }

  public get label() {
    if (this.userStatus) {
      return this.userStatus.label;
    }
    return null;
  }

  public set label(value) {
    if (this.userStatus) {
      this.userStatus.label = value;
    }
  }

  public get customName() {
    if (this.userStatus) {
      return this.userStatus.customName;
    }
    return null;
  }

  public set customName(value) {
    if (this.userStatus) {
      this.userStatus.customName = value;
    }
  }

  public saveLabel() {
    this.backendService
      .addLabelToUser(this.userStatus.userId, this.label)
      .pipe(
        concatMap((x) =>
          this.backendService.getProfilesUnderLabel(
            x.label,
            this.userId,
            true,
            false,
            false
          )
        ),
        monitor(this.labelStreamMonitor)
      )
      .subscribe(() => {
        this.init();
      });
  }

  public removeLabel() {
    this.backendService
      .removeLabelFromUser(this.userStatus.userId)
      .pipe(
        concatMap((x) =>
          this.backendService.getProfilesUnderLabel(
            x.label,
            this.userId,
            true,
            false,
            false
          )
        ),
        monitor(this.labelStreamMonitor)
      )
      .subscribe(() => {
        this.init();
        this.profilesUnderLabel = null;
      });
  }

  public saveCustomName() {
    this.backendService
      .addCustomNameToUser(this.userStatus.userId, this.customName)
      .pipe(monitor(this.labelStreamMonitor))
      .subscribe(() => {
        this.toastrService.info(
          `"${this.customName}" beállítva, mint egyedi név.`,
          this.userStatus.lastKnownNames.displayName
        );
      });
  }

  public removeCustomName() {
    this.backendService
      .removeLabelFromUser(this.userStatus.userId)
      .pipe(monitor(this.labelStreamMonitor))
      .subscribe(() => {
        this.toastrService.info(
          `"${this.customName}" eltávolítva, mint egyedi név.`,
          this.userStatus.lastKnownNames.displayName
        );
        this.customName = null;
      });
  }

  public ngOnInit() {}

  public init() {
    forkJoin(
      this.backendService.getAllWatchedForums(),
      this.backendService.getUserData(this.userId, true, true, true)
    )
      .pipe(monitor(this.mainStreamMonitor))
      .subscribe(([watchedForums, userStatus]) => {
        this.userStatus = userStatus;
        if (this.userStatus.label) {
          this.backendService
            .getProfilesUnderLabel(
              userStatus.label,
              this.userId,
              true,
              true,
              false
            )
            .pipe(monitor(this.labelStreamMonitor))
            .subscribe((x) => (this.profilesUnderLabel = x));
        }
        watchedForums.forEach((forum) => {
          this.forumData[forum.disqusID] = forum;
        });
        if (this.userStatus) {
          this.localPersistenceService.addNewLastCheckedUser({
            userName: this.userStatus.lastKnownNames.userName,
            displayName: this.userStatus.lastKnownNames.displayName,
            userId: this.userStatus.userId,
            customName: this.userStatus.customName
          });
        }
        this.hasMoreResults = true;
        this.limit = 50;
        this.offset = 0;
        this.comments = null;
      });
  }

  public resetUserComments() {
    this.offset = 0;
    this.comments = [];
  }

  public getUserComments() {
    this.comments = maybe(this.comments).orElse([]);
    this.backendService
      .getWatchedUserComments(this.userStatus.userId, this.limit, this.offset)
      .pipe(monitor(this.commentStreamMonitor))
      .subscribe((regorings) => {
        this.hasMoreResults = regorings.length === this.limit;
        this.comments.push(...regorings);
      });
  }

  public async removeUserFromWatchList() {
    this.userManagementService
      .removeUserFromWatchList(this.userStatus.userId)
      .subscribe((_) => {
        this.queryUserStatus();
      });
  }

  public downloadSavedComments() {
    this.backendService.downloadFiles(this.userStatus.userId);
  }

  public addUserToWatchList() {
    this.userManagementService
      .addUserToWatchList(this.userStatus.userId)
      .subscribe((_) => {
        this.queryUserStatus();
      });
  }

  public async blockUser() {
    this.userManagementService
      .blockUser(this.userStatus.userId)
      .subscribe((_) => {
        this.queryUserStatus();
      });
  }

  public async unblockUser() {
    this.userManagementService
      .unblockUser(this.userStatus.userId)
      .subscribe((_) => {
        this.queryUserStatus();
      });
  }

  public ngOnDestroy(): void {}

  protected queryUserStatus(): void {
    this.backendService
      .getUserData(this.userId, true, true, true)
      .subscribe((x) => (this.userStatus = x));
  }

  public userSelected(user: IUser) {
    this.router.navigate(["user-file", user.userId]);
  }

  public onHeatmapEntryClick(value: any) {
    const modalRef = this.bsModalService.show(CommentResultDialogComponent, {
      class: "modal-lg  full-dialog"
    }).content as CommentResultDialogComponent;
    modalRef.displayComments(this.userId, value.time, value.forumId);
  }
}
