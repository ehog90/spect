import {Component, OnInit} from '@angular/core';
import {ActivatedRoute, Router} from '@angular/router';
import {Subject} from 'rxjs';

@Component({
  selector: 'regor-search',
  templateUrl: './search.component.html',
  styleUrls: ['./search.component.scss']
})
export class SearchComponent implements OnInit {
  public static searchRequested = new Subject<string | null>();
  public whereToSearch: string;
  public searchString = '';

  constructor(
    private activatedRoute: ActivatedRoute,
    private router: Router
  ) {
    this.activatedRoute.url.subscribe(x => {
    });
    activatedRoute.url.subscribe(_ => {
      this.whereToSearch = activatedRoute.snapshot.children[0].routeConfig.path;
      this.searchString = activatedRoute.snapshot.children[0].params['search'];
    });
  }

  public ngOnInit() {
  }

  public onKeyDown(event) {
    if (event.key === 'Enter') {
      this.search();
    }
  }

  public switchSource(source: string) {
    if (this.searchString) {
      this.router.navigate(['search', source, {search: this.searchString}]);
    } else {
      this.router.navigate(['search', source]);
    }
  }

  public search() {
    if (!this.searchString) {
      return;
    }
    SearchComponent.searchRequested.next(this.searchString);
    this.router.navigate(['search', this.whereToSearch, {search: this.searchString}]);
  }

  public clear() {
    this.searchString = null;
    this.router.navigate(['search', this.whereToSearch]);
    SearchComponent.searchRequested.next(null);
  }
}
