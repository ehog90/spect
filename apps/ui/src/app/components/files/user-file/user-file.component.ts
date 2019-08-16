import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { IComment, IUser, IUserActivity, IWatchedForum } from '@app/interfaces';
import { ObservableComponent } from '@components-base/observable.component';
import {
  CommentResultDialogComponent,
  CommentsSource,
} from '@components/comment-result-dialog/comment-result-dialog.component';
import { FullScreenDialogWrapperComponent } from '@components/full-screen-dialog-wrapper/full-screen-dialog-wrapper';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { BackendService } from '@services/backend.service';
import { EssentialDataService } from '@services/data/essential-data.service';
import { UserDataService } from '@services/data/user-data.service';
import { LocalPersistenceService } from '@services/local-persistence.service';
import { UserManagementService } from '@services/user-management.service';
import { BsModalService } from 'ngx-bootstrap';
import { ToastrService } from 'ngx-toastr';
import { forkJoin } from 'rxjs';
import { concatMap } from 'rxjs/operators';

@Component({
  selector: "regor-user-file",
  templateUrl: "./user-file.component.html",
  styleUrls: ["./user-file.component.scss"]
})
export class UserFileComponent extends ObservableComponent
  implements OnInit, OnDestroy {
  // #region Properties (11)

  public commentStreamMonitor = createMonitor();
  public comments: IComment[] | null = null;
  public displayedInDialog = false;
  public forumData: { [key: string]: IWatchedForum } = {};
  public idVisible = false;
  public labelActivity: IUserActivity | null = null;
  public labelStreamMonitor = createMonitor();
  public mainStreamMonitor = createMonitor();
  public profilesUnderLabel: IUser[] | null = null;
  public userId: string;
  public userStatus: IUser | null;

  // #endregion Properties (11)

  // #region Constructors (1)

  constructor(
    private userManagementService: UserManagementService,
    private backendService: BackendService,
    private userDataService: UserDataService,
    private essentialDataService: EssentialDataService,
    private activatedRoute: ActivatedRoute,
    private bsModalService: BsModalService,
    private router: Router,
    private toastrService: ToastrService,
    private localPersistenceService: LocalPersistenceService
  ) {
    super();
  }

  // #endregion Constructors (1)

  // #region Public Accessors (4)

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

  // #endregion Public Accessors (4)

  // #region Public Methods (15)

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

  public downloadSavedComments() {
    this.backendService.downloadFiles(this.userStatus.userId);
  }

  public init() {
    forkJoin(
      this.essentialDataService.getEssentialData(),
      this.userDataService.getUserData(this.userId, true, true, true)
    )
      .pipe(monitor(this.mainStreamMonitor))
      .subscribe(([essentialData, userStatus]) => {
        this.labelActivity = null;
        this.userStatus = userStatus;
        if (this.userStatus.label) {
          this.userDataService
            .getUsersUnderLabel(
              userStatus.label,
              this.userId,
              true,
              true,
              false
            )
            .pipe(monitor(this.labelStreamMonitor))
            .subscribe((x) => (this.profilesUnderLabel = x));
        }
        essentialData.watchedForums.forEach((forum) => {
          this.forumData[forum.disqusID] = forum;
        });
        if (this.userStatus) {
          this.localPersistenceService.addNewLastCheckedUser({
            userName: this.userStatus.lastKnownNames.userName,
            displayName: this.userStatus.lastKnownNames.displayName,
            userId: this.userStatus.userId,
            customName: this.userStatus.customName
          });
          if (this.userStatus.label) {
            this.backendService
              .getAggregatedHeatmapForLabel(this.userStatus.label)
              .pipe()
              .subscribe((activity) => (this.labelActivity = activity));
          }
        }
        this.comments = null;
      });
  }

  public ngOnDestroy(): void {}

  public ngOnInit() {
    if (!this.displayedInDialog) {
      const routeSubscription = this.activatedRoute.params.subscribe(
        (params) => {
          if (params.userId) {
            this.userId = params.userId;
            this.init();
          }
        }
      );
      this.addSubscription(routeSubscription);
    }
  }

  public onUsersHeatmapEntryClick(value: any, source: CommentsSource) {
    const modalRef = this.bsModalService.show(
      FullScreenDialogWrapperComponent,
      {
        class: "modal-lg full-dialog-solid",
        animated: false
      }
    ).content as FullScreenDialogWrapperComponent;
    const commentsComponent = modalRef.addComponent<
      CommentResultDialogComponent
    >(CommentResultDialogComponent);
    commentsComponent.displayComments(
      source === "USER" ? this.userId : this.label,
      value.time,
      source,
      value.forumId
    );
  }

  public removeCustomName() {
    this.userDataService
      .removeCustomNameFromUser(this.userStatus.userId)
      .subscribe(() => {
        this.toastrService.info(
          `Egyedi név törölve.`,
          this.userStatus.lastKnownNames.displayName
        );
        this.customName = null;
      });
  }

  public removeLabel() {
    this.userDataService
      .removeLabelFromUser(this.userStatus.userId)
      .pipe(
        concatMap((x) =>
          this.userDataService.getUsersUnderLabel(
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

  public async removeUserFromWatchList() {
    this.userManagementService
      .removeUserFromWatchList(this.userStatus.userId)
      .subscribe((_) => {
        this.queryUserStatus();
      });
  }

  public resetUserComments() {
    this.comments = [];
  }

  public saveCustomName() {
    this.userDataService
      .addCustomNameToUser(this.userStatus.userId, this.customName)
      .subscribe(() => {
        this.toastrService.info(
          `"${this.customName}" beállítva, mint egyedi név.`,
          this.userStatus.lastKnownNames.displayName
        );
      });
  }

  public saveLabel() {
    this.userDataService
      .addLabelToUser(this.userStatus.userId, this.label)
      .pipe(
        concatMap((x) =>
          this.userDataService.getUsersUnderLabel(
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

  public async unblockUser() {
    this.userManagementService
      .unblockUser(this.userStatus.userId)
      .subscribe((_) => {
        this.queryUserStatus();
      });
  }

  public userSelected(user: IUser) {
    this.router.navigate(["user-file", user.userId]);
  }

  // #endregion Public Methods (15)

  // #region Protected Methods (1)

  protected queryUserStatus(): void {
    this.userDataService
      .getUserData(this.userId, true, true, true)
      .subscribe((x) => (this.userStatus = x));
  }

  // #endregion Protected Methods (1)
}
