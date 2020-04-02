import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { ICachedUser, IUser } from '@app/interfaces';
import { UserDataService } from '@services/data/user-data.service';
import { TypeaheadMatch } from 'ngx-bootstrap';
import { Observable } from 'rxjs';
import { mergeMap } from 'rxjs/operators';

interface DataSourceType {
   // #region Properties (3)

   id: number;
   name: string;
   region: string;

   // #endregion Properties (3)
}

@Component({
   selector: 'regor-user-search-typeahead',
   templateUrl: './user-search-typeahead.component.html',
   styleUrls: ['./user-search-typeahead.component.scss']
})
export class UserSearchTypeaheadComponent implements OnInit {
   // #region Properties (6)

   public asyncSelected: string;
   public loading = false;
   public noResult = false;
   public dataSource: Observable<DataSourceType[]>;
   public keyword = '';
   @Input() public placeholder = 'Felhasználó keresése';
   public userDataSource: Observable<ICachedUser[]>;
   @Output() public userSelected = new EventEmitter<IUser>();
   @Input() public showDismissButton = false;
   @Output() public dismiss = new EventEmitter();

   // #endregion Properties (6)

   // #region Constructors (1)

   constructor(private userDataService: UserDataService) {}

   // #endregion Constructors (1)

   // #region Public Methods (3)

   public ngOnInit() {
      this.userDataSource = new Observable((observer: any) => {
         observer.next(this.keyword);
      }).pipe(mergeMap((keyword: string) => this.userDataService.searchUserFromCache(keyword, 10)));
   }

   public onTyping(searchString: string): Observable<ICachedUser[]> {
      return this.userDataService.searchUserFromCache(searchString, 10);
   }

   public typeaheadOnSelect(e: TypeaheadMatch): void {
      this.userSelected.emit(e.item);
      this.keyword = null;
   }

   public changeTypeaheadLoading(loading: boolean): void {
      this.loading = loading;
      this.noResult = false;
   }

   public typeaheadNoResults(noResult: boolean): void {
      this.noResult = noResult;
   }

   // #endregion Public Methods (3)
}
