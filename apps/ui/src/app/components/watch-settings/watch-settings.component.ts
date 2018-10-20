import {HttpErrorResponse} from '@angular/common/http';
import {Component, OnInit} from '@angular/core';
import {BsModalService} from 'ngx-bootstrap';
import {flatMap, take} from 'rxjs/operators';
import {IWatchedEntity, IWatchedForum, IWatchRule} from '../../interfaces';
import {createMonitor} from '../../rx-extensions';
import {BackendService} from '../../services';
import {ForumEditorDialogComponent} from '../forum-editor-dialog/forum-editor-dialog.component';
import {WatchRuleComponent} from '../watch-rule/watch-rule.component';

@Component({
  selector: 'regor-watch-settings',
  templateUrl: './watch-settings.component.html',
  styleUrls: ['./watch-settings.component.scss']
})
export class WatchSettingsComponent implements OnInit {
  public watchRules: IWatchRule[] = [];
  public allUsers: IWatchedEntity[] = [];
  public userNameToAdd: string;
  public userIdToAdd: string;
  public streamMonitor = createMonitor();
  public watchedForums: IWatchedForum[] = [];
  public forumNameToAdd: string;
  public forumIdToAdd: string;
  public backgroundColor = '#333333';
  public foregroundColor = '#FF9900';

  constructor(private backendService: BackendService, private bsModalService: BsModalService) {
  }

  public addNewUser() {
    this.backendService.addUser(this.userIdToAdd, this.userNameToAdd).subscribe(x => {
      this.userNameToAdd = null;
      this.userIdToAdd = null;
      this.getAllUsers();
    }, (error: HttpErrorResponse) => {
      let errorMessage = 'Ismeretlen hiba!';
      if (error.status === 500) {
        errorMessage = 'Ez a felhasználó már a figyeltek között szerepel!';
      }
      alert(errorMessage);
    });
  }

  public addWatchRule() {
    const watchRuleCmp = this.bsModalService.show(WatchRuleComponent, {class: 'modal-lg'}).content;
    watchRuleCmp.savedSubject.subscribe(() => this.getWatchRules());
  }

  public editWatchRule(watchRule: IWatchRule) {
    const watchRuleCmp = this.bsModalService.show(WatchRuleComponent, {class: 'modal-lg bg-dark'}).content as WatchRuleComponent;
    watchRuleCmp.isInEditMode = true;
    watchRuleCmp.name = watchRule.name;
    watchRuleCmp.matchKeywords = watchRule.matchRules;
    watchRuleCmp.ignoredKeywords = watchRule.ignoreRules;
    watchRuleCmp.saveComments = watchRule.saveComments;
    watchRuleCmp.savedSubject.subscribe(() => this.getWatchRules());
  }

  public deleteWatchRule(watchRule: IWatchRule) {
    if (confirm('Biztos?')) {
      this.backendService.deleteWatchRule(watchRule.slug).subscribe(() => this.getWatchRules());
    }
  }

  public editForum(watchedForum: IWatchedForum | null = null) {
    const forumDialog = this.bsModalService.show(ForumEditorDialogComponent, {class: 'modal-lg'}).content as ForumEditorDialogComponent;
    if (watchedForum) {
      forumDialog.watchedForum = watchedForum;
    }
    forumDialog.save.pipe(
      take(1),
      flatMap(x => this.backendService.putWatchedForum(x)),
    ).subscribe(() => {
      this.getAllForums();
    });
  }

  public removeUser(id: string) {
    this.backendService.deleteUser(id).subscribe(x => {
      this.getAllUsers();
    }, _ => {
    });
  }

  public removeForum(id: string) {
    if (!confirm(`Biztosan törlöd ezt: ${id}?`)) {
      return;
    }
    this.backendService.deleteWatchedForum(id).subscribe(() => {
      this.getAllForums();
    }, _ => {
    });
  }

  public getAllUsers() {
    this.backendService.getWatchedUsers().subscribe(users => this.allUsers = users);
  }

  public getAllForums() {
    this.backendService.getAllWatchedForums().subscribe(f => this.watchedForums = f);
  }

  public getWatchRules() {
    this.backendService.getWatchRules().subscribe(wr => this.watchRules = wr);
  }

  public ngOnInit() {
    this.getAllUsers();
    this.getAllForums();
    this.getWatchRules();
  }

}
