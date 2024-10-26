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
   template: `
      <div
         class="spect-input input-group"
         [class.input-group-md]="sizeClass === 'md'"
         [class.input-group-lg]="sizeClass === 'lg'"
      >
         <span class="input-group-text">
            @if (!loading && !noResult) {
               <fa-icon icon="user"></fa-icon>
            }
            @if (noResult) {
               <fa-icon icon="frown"></fa-icon>
            }
            @if (loading) {
               <fa-icon [icon]="['fas', 'spinner']" animation="spin"></fa-icon>
            }
         </span>
         <input
            type="search"
            [typeaheadAsync]="true"
            [isAnimated]="true"
            [typeahead]="userDataSource"
            [typeaheadOptionsLimit]="10"
            [typeaheadWaitMs]="500"
            (typeaheadLoading)="changeTypeaheadLoading($event)"
            (typeaheadNoResults)="typeaheadNoResults($event)"
            (typeaheadOnSelect)="typeaheadOnSelect($event)"
            [typeaheadItemTemplate]="userTemplate"
            class="form-control empty spect-input"
            [(ngModel)]="keyword"
            [placeholder]="placeholder"
         />

         <span class="input-group-text">
            <fa-icon icon="times" (click)="dismiss.next(false)"></fa-icon>
         </span>
      </div>
      <ng-template #userTemplate let-model="item" let-index="index">
         <div class="d-flex align-items-center">
            <div>
               @if (model.status !== 'DELETED') {
                  <img
                     class="rounded-circle me-2 avatar"
                     [regorProfilePicture]="model.lastKnownNames.userName"
                     pictureTarget="SRC"
                     [alt]="model.lastKnownNames.userName"
                  />
               }
            </div>
            <div>
               <div>
                  @if (model.customName) {
                     <span>{{ model.customName }}</span>
                  }
                  @if (!model.customName) {
                     <span>
                        {{ model.lastKnownNames.displayName }} ({{ model.lastKnownNames.userName }})</span
                     >
                  }
                  @if (model.status === 'DELETED') {
                     <span class="me-2">
                        <fa-icon [icon]="['fas', 'skull-crossbones']" class="me-1"></fa-icon>
                     </span>
                  }
               </div>
               <div class="details">
                  <span class="badge rounded-pill bg-dark text-primary me-1">{{ model.userId }}</span>
                  @if (model.customName) {
                     <span class="badge rounded-pill bg-dark text-primary"
                        >{{ model.lastKnownNames.displayName }} ({{ model.lastKnownNames.userName }})</span
                     >
                  }
               </div>
            </div>
         </div>
      </ng-template>
   `,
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
