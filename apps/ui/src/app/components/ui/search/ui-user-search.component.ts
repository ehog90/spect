import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IUser } from '@app/interfaces';
import { ProfilePictureDirective } from '@directives/profile-picture.directive';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { UserDataService } from '@services/data/user-data.service';
import { TypeaheadMatch, TypeaheadModule } from 'ngx-bootstrap/typeahead';
import { Observable } from 'rxjs';
import { mergeMap } from 'rxjs/operators';

@UntilDestroy()
@Component({
   selector: 'regor-ui-user-search',
   template: `
      <div class="ui-search">
         <span class="ui-search-leading">
            @if (loading()) {
               <fa-icon [icon]="['fas', 'spinner']" animation="spin" />
            } @else if (noResult()) {
               <fa-icon [icon]="['fas', 'frown']" />
            } @else {
               <fa-icon [icon]="['fas', 'user']" />
            }
         </span>
         <input
            type="search"
            class="ui-search-input"
            [typeaheadAsync]="true"
            [isAnimated]="true"
            [typeahead]="userDataSource"
            [typeaheadOptionsLimit]="10"
            [typeaheadWaitMs]="500"
            (typeaheadLoading)="changeTypeaheadLoading($event)"
            (typeaheadNoResults)="typeaheadNoResults($event)"
            (typeaheadOnSelect)="typeaheadOnSelect($event)"
            [typeaheadItemTemplate]="userTemplate"
            [(ngModel)]="keyword"
            [placeholder]="placeholder()"
         />
         @if (keyword()) {
            <button type="button" class="ui-search-action" (click)="clear()" aria-label="Törlés">
               <fa-icon [icon]="['fas', 'times']" />
            </button>
         }
      </div>
      <ng-template #userTemplate let-model="item">
         <div class="ui-match">
            @if (model.status !== 'DELETED') {
               <img
                  class="ui-match-avatar"
                  [regorProfilePicture]="model.lastKnownNames.userName"
                  pictureTarget="SRC"
                  [alt]="model.lastKnownNames.userName"
               />
            } @else {
               <span class="ui-match-avatar ui-match-deleted">
                  <fa-icon [icon]="['fas', 'skull-crossbones']" />
               </span>
            }
            <span class="ui-match-texts">
               <span class="ui-match-title">
                  @if (model.customName) {
                     {{ model.customName }}
                  } @else {
                     {{ model.lastKnownNames.displayName }} ({{ model.lastKnownNames.userName }})
                  }
               </span>
               <span class="ui-match-sub">
                  {{ model.userId }}
                  @if (model.customName) {
                     · {{ model.lastKnownNames.displayName }} ({{ model.lastKnownNames.userName }})
                  }
               </span>
            </span>
         </div>
      </ng-template>
   `,
   styleUrls: ['./search-box.scss'],
   imports: [FaIconComponent, FormsModule, TypeaheadModule, ProfilePictureDirective],
})
export class UiUserSearchComponent implements OnInit {
   private userDataService = inject(UserDataService);

   // #region Properties (6)

   public readonly keyword = signal('');
   public readonly loading = signal(false);
   public readonly noResult = signal(false);
   public readonly placeholder = input('Felhasználó keresése');
   public userDataSource: Observable<IUser[]>;
   public readonly userSelected = output<IUser>();

   // #endregion Properties (6)

   // #region Public Methods (5)

   public changeTypeaheadLoading(loading: boolean): void {
      this.loading.set(loading);
      this.noResult.set(false);
   }

   public clear() {
      this.keyword.set('');
   }

   public ngOnInit() {
      this.userDataSource = new Observable((observer: any) => {
         observer.next(this.keyword());
      }).pipe(
         untilDestroyed(this),
         mergeMap((keyword: string) => this.userDataService.searchUserCache(keyword, 5)),
      );
   }

   public typeaheadNoResults(noResult: boolean): void {
      this.noResult.set(noResult);
   }

   public typeaheadOnSelect(e: TypeaheadMatch): void {
      this.userSelected.emit(e.item);
      this.keyword.set('');
   }

   // #endregion Public Methods (5)
}
