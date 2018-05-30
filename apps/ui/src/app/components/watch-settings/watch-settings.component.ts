import {HttpErrorResponse} from '@angular/common/http';
import {Component, OnInit} from '@angular/core';
import {BsModalService} from 'ngx-bootstrap';
import {IWatchedEntity, IWatchRule} from '../../interfaces';
import {BackendService} from '../../services/backend.service';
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
  public isBusy = false;
  public allForums: IWatchedEntity[] = [];
  public forumNameToAdd: string;
  public forumIdToAdd: string;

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

  public addNewForum() {
    this.backendService.addForum(this.forumIdToAdd, this.forumNameToAdd).subscribe(x => {
      this.forumNameToAdd = null;
      this.forumIdToAdd = null;
      this.getAllForums();
    }, (error: HttpErrorResponse) => {
      let errorMessage = 'Ismeretlen hiba!';
      if (error.status === 500) {
        errorMessage = 'Ez a fórum már a figyeltek között szerepel!';
      }
      alert(errorMessage);
    });
  }
  public removeUser(id: string) {
    this.backendService.deleteUser(id).subscribe(x => {
      this.getAllUsers();
    }, _ => {
    });
  }
  public removeForum(id: string) {
    this.backendService.deleteForum(id).subscribe(x => {
      this.getAllForums();
    }, _ => {
    });
  }
  public getAllUsers() {
    this.backendService.getWatchedUsers().subscribe(users => this.allUsers = users);
  }
  public getAllForums() {
    this.backendService.getWatchedForums().subscribe(users => this.allForums = users);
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
