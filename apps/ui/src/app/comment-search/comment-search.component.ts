import {Component, OnInit} from '@angular/core';
import {ActivatedRoute, Router} from '@angular/router';
import {BackendService} from '../services/backend.service';
import {Subject} from 'rxjs/Subject';
import 'rxjs/add/operator/debounceTime';
import {ISavedComment} from '../interfaces';

@Component({
  selector: 'regor-comment-search',
  templateUrl: './comment-search.component.html',
  styleUrls: ['./comment-search.component.scss']
})
export class CommentSearchComponent implements OnInit {
  public whereToSearch: '24hr' | 'all' | null;
  public searchString: string | null;
//  public searchStringSubject = new Subject<string>();
  public isBusy = false;
  public results: ISavedComment[] | null;

  public get keyword() {
    if (!this.searchString) {
      return this.searchString;
    }
    const parts = this.searchString.split(':');
    if (parts.length !== 2) {
      return this.searchString;
    } else {
      if (!parts[0] || !parts[1]) {
        return this.searchString;
      }
      return parts[1];
    }
  }

  constructor(private activatedRoute: ActivatedRoute, private backendService: BackendService, private router: Router) {
    /*this.searchStringSubject.debounceTime(500).subscribe(() => {
      this.search();
    });*/
    this.activatedRoute.params.subscribe(params => {
      this.results = null;
      if (params['where']) {
        this.whereToSearch = params['where'];
      }
      if (params['searchString']) {
        this.searchString = params['searchString'];
        this.isBusy = true;
        this.backendService.searchComments(this.whereToSearch, this.searchString).subscribe(results => {
          this.results = results;
          this.isBusy = false;
        });
      }
    });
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
    this.router.navigate(['comment-search', this.whereToSearch, this.searchString]);
  }

  public switchSource(source: string) {
    if (this.searchString) {
      this.router.navigate(['comment-search', source, this.searchString]);
    } else {
      this.router.navigate(['comment-search', source]);
    }
  }

  public clear() {
    this.router.navigate(['comment-search', this.whereToSearch]);
  }

  ngOnInit() {
  }

}
