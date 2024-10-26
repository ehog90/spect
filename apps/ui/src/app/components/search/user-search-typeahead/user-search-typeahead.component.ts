import { Component, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { IUser } from '@app/interfaces';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { UserDataService } from '@services/data/user-data.service';
import { TypeaheadMatch, TypeaheadModule } from 'ngx-bootstrap/typeahead';
import { Observable } from 'rxjs';
import { mergeMap } from 'rxjs/operators';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { FormsModule } from '@angular/forms';
import { ProfilePictureDirective } from '../../../directives/profile-picture.directive';

interface DataSourceType {
   // #region Properties (3)

   id: number;
   name: string;
   region: string;

   // #endregion Properties (3)
}

@UntilDestroy()
@Component({
   selector: 'regor-user-search-typeahead',
   templateUrl: './user-search-typeahead.component.html',
   styleUrls: ['./user-search-typeahead.component.scss'],
   standalone: true,
   imports: [FaIconComponent, FormsModule, TypeaheadModule, ProfilePictureDirective],
})
export class UserSearchTypeaheadComponent implements OnInit {
   private userDataService = inject(UserDataService);

   // #region Properties (11)

   public asyncSelected: string;
   public dataSource: Observable<DataSourceType[]>;
   @Output() public dismiss = new EventEmitter();
   public keyword = '';
   public loading = false;
   public noResult = false;
   @Input() public placeholder = 'Felhasználó keresése';
   @Input() public showDismissButton = false;
   @Input() public sizeClass: 'md' | 'lg' = 'lg';
   public userDataSource: Observable<IUser[]>;
   @Output() public userSelected = new EventEmitter<IUser>();

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (11)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (4)

   public changeTypeaheadLoading(loading: boolean): void {
      this.loading = loading;
      this.noResult = false;
   }

   public ngOnInit() {
      this.userDataSource = new Observable((observer: any) => {
         observer.next(this.keyword);
      }).pipe(
         untilDestroyed(this),
         mergeMap((keyword: string) => this.userDataService.searchUserCache(keyword, 5)),
      );
   }

   public typeaheadNoResults(noResult: boolean): void {
      this.noResult = noResult;
   }

   public typeaheadOnSelect(e: TypeaheadMatch): void {
      this.userSelected.emit(e.item);
      this.keyword = '';
   }

   // #endregion Public Methods (4)
}
