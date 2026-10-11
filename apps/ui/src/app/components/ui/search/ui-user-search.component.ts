import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IUser } from '@app/interfaces';
import { ProfilePictureDirective } from '@directives/profile-picture.directive';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { UserDataService } from '@services/data/user-data.service';
import { RegorTypeaheadDirective } from '@app/overlays/typeahead.directive';
import { Observable } from 'rxjs';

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
            [regorTypeahead]="search"
            [typeaheadOptionsLimit]="10"
            [typeaheadWaitMs]="500"
            [typeaheadItemTemplate]="userTemplate"
            (typeaheadLoading)="changeTypeaheadLoading($event)"
            (typeaheadNoResults)="typeaheadNoResults($event)"
            (typeaheadOnSelect)="typeaheadOnSelect($event)"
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
   imports: [FaIconComponent, FormsModule, RegorTypeaheadDirective, ProfilePictureDirective],
})
export class UiUserSearchComponent {
   private userDataService = inject(UserDataService);

   // #region Properties (6)

   public readonly keyword = signal('');
   public readonly loading = signal(false);
   public readonly noResult = signal(false);
   public readonly placeholder = input('Felhasználó keresése');
   public readonly userSelected = output<IUser>();

   // #endregion Properties (6)

   // #region Public Methods (5)

   public readonly search = (term: string): Observable<IUser[]> =>
      this.userDataService.searchUserCache(term, 5);

   public changeTypeaheadLoading(loading: boolean): void {
      this.loading.set(loading);
      this.noResult.set(false);
   }

   public clear() {
      this.keyword.set('');
   }

   public typeaheadNoResults(noResult: boolean): void {
      this.noResult.set(noResult);
   }

   public typeaheadOnSelect(user: IUser): void {
      this.userSelected.emit(user);
      this.keyword.set('');
   }

   // #endregion Public Methods (5)
}
