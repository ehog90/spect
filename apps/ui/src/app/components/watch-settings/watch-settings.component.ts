import { Component, OnInit } from "@angular/core";
import { BsModalService } from "ngx-bootstrap";
import { flatMap, take } from "rxjs/operators";

import { IUser, IWatchedForum, IWatchRule } from "../../interfaces";
import { createMonitor } from "../../rx-extensions";
import { BackendService } from "../../services";
import { ForumEditorDialogComponent } from "../forum-editor-dialog/forum-editor-dialog.component";
import { FullScreenDialogWrapperComponent } from "../full-screen-dialog-wrapper/full-screen-dialog-wrapper";
import { WatchRuleComponent } from "../watch-rule/watch-rule.component";

@Component({
  selector: "regor-watch-settings",
  templateUrl: "./watch-settings.component.html",
  styleUrls: ["./watch-settings.component.scss"]
})
export class WatchSettingsComponent implements OnInit {
  public watchRules: IWatchRule[] = [];
  public allUsers: IUser[] = [];
  public streamMonitor = createMonitor();
  public watchedForums: IWatchedForum[] = [];

  constructor(
    private backendService: BackendService,
    private bsModalService: BsModalService
  ) {}

  public addWatchRule() {
    const modalRef = this.bsModalService.show(
      FullScreenDialogWrapperComponent,
      {
        class: "modal-lg full-dialog-opaque-light",
        animated: false
      }
    ).content as FullScreenDialogWrapperComponent;
    const watchRuleCmp = modalRef.addComponent<WatchRuleComponent>(
      WatchRuleComponent
    );
    watchRuleCmp.savedSubject.subscribe(() => this.getWatchRules());
  }

  public editWatchRule(watchRule: IWatchRule) {
    const modalRef = this.bsModalService.show(
      FullScreenDialogWrapperComponent,
      {
        class: "modal-lg full-dialog-opaque-light",
        animated: false
      }
    ).content as FullScreenDialogWrapperComponent;
    const watchRuleCmp = modalRef.addComponent<WatchRuleComponent>(
      WatchRuleComponent
    );
    watchRuleCmp.isInEditMode = true;
    watchRuleCmp.name = watchRule.name;
    watchRuleCmp.matchKeywords = watchRule.matchRules;
    watchRuleCmp.ignoredKeywords = watchRule.ignoreRules;
    watchRuleCmp.saveComments = watchRule.saveComments;
    watchRuleCmp.savedSubject.subscribe(() => this.getWatchRules());
  }

  public deleteWatchRule(watchRule: IWatchRule) {
    if (confirm("Biztos?")) {
      this.backendService
        .deleteWatchRule(watchRule.slug)
        .subscribe(() => this.getWatchRules());
    }
  }
  public editForum(watchedForum: IWatchedForum | null = null) {
    const modalRef = this.bsModalService.show(
      FullScreenDialogWrapperComponent,
      {
        class: "modal-lg full-dialog-opaque-light",
        animated: false
      }
    ).content as FullScreenDialogWrapperComponent;
    const forumDialog = modalRef.addComponent<ForumEditorDialogComponent>(
      ForumEditorDialogComponent
    );
    if (watchedForum) {
      forumDialog.watchedForum = watchedForum;
    }
    forumDialog.save
      .pipe(
        take(1),
        flatMap((x) => this.backendService.putWatchedForum(x))
      )
      .subscribe(() => {
        this.getAllForums();
      });
  }

  public removeUser(id: string) {
    this.backendService.unwatchUser(id).subscribe(
      (x) => {
        this.getAllUsers();
      },
      (_) => {}
    );
  }

  public removeForum(id: string) {
    if (!confirm(`Biztosan törlöd ezt: ${id}?`)) {
      return;
    }
    this.backendService.deleteWatchedForum(id).subscribe(
      () => {
        this.getAllForums();
      },
      (_) => {}
    );
  }

  public getAllUsers() {
    this.backendService
      .getWatchedUsers()
      .subscribe((users) => (this.allUsers = users));
  }

  public getAllForums() {
    this.backendService
      .getAllWatchedForums()
      .subscribe((f) => (this.watchedForums = f));
  }

  public getWatchRules() {
    this.backendService
      .getWatchRules()
      .subscribe((wr) => (this.watchRules = wr));
  }

  public ngOnInit() {
    this.getAllUsers();
    this.getAllForums();
    this.getWatchRules();
  }
}
