import {Component, OnInit} from '@angular/core';
import {ActivatedRoute, Router} from '@angular/router';
import {ICachedResult, IUserSearch} from '../../interfaces';
import {BackendService} from '../../services/backend.service';
import {Subject} from 'rxjs/Subject';
import 'rxjs/add/operator/debounceTime';
import {LocalPersistenceService} from '../../services/local-persistence.service';

@Component({
  selector: 'regor-user-search',
  templateUrl: './user-search.component.html',
  styleUrls: ['./user-search.component.scss']
})
export class UserSearchComponent implements OnInit {
  public searchString: string | null;
  public results: ICachedResult<IUserSearch[]> | null;
  public isBusy = false;
  public searchStringSubject = new Subject<string>();

  constructor(
    private activatedRoute: ActivatedRoute,
    private router: Router,
    private backendService: BackendService,
    public localPersistenceService: LocalPersistenceService) {
    this.searchStringSubject.debounceTime(500).subscribe(() => {
      this.search();
    });
    this.activatedRoute.params.subscribe(param => {
      if (param['searchString']) {
        this.searchString = param['searchString'];
        this.isBusy = true;
        this.results = null;
        this.backendService.searchUser(this.searchString).subscribe(x => {
          this.results = x;
          this.isBusy = false;
        });
      }
    });
  }

  ngOnInit(): void {
  }

  public onKeyDown(event) {
    if (event.key === 'Enter') {
      this.search();
    }
  }

  public search() {
    if (!this.searchString) {
      return;
    }
    this.router.navigate(['user-search', this.searchString]);
  }

  public clear() {
    this.router.navigate(['user-search']);
  }

  public openUser(user: IUserSearch) {
    this.localPersistenceService.addNewLastCheckedUser(user);
    this.router.navigate(['user-file', user.userId]);
  }
}
