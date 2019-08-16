import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { ICachedUser, IUser } from '@app/interfaces';
import { UserDataService } from '@services/data/user-data.service';
import { TypeaheadMatch } from 'ngx-bootstrap';
import { Observable } from 'rxjs';

@Component({
  selector: 'regor-user-search-typeahead',
  templateUrl: './user-search-typeahead.component.html',
  styleUrls: ['./user-search-typeahead.component.scss']
})
export class UserSearchTypeaheadComponent implements OnInit {
  // #region Properties (3)

  @Input() public placeholder = 'Felhasználó keresése';
  public searchString = '';
  @Output() public userSelected = new EventEmitter<IUser>();

  // #endregion Properties (3)

  // #region Constructors (1)

  constructor(private userDataService: UserDataService) {}

  // #endregion Constructors (1)

  // #region Public Methods (3)

  public ngOnInit() {}

  public onTyping(searchString: string): Observable<ICachedUser[]> {
    return this.userDataService.searchUserFromCache(searchString, 10);
  }

  public typeaheadOnSelect(e: TypeaheadMatch): void {
    this.userSelected.emit(e.item);
    this.searchString = null;
  }

  // #endregion Public Methods (3)
}
