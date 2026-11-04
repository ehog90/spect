import { Component, inject, input, output } from '@angular/core';
import { User } from '@app/types/user.type';
import { ProfilePictureDirective } from '@directives/profile-picture.directive';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { UserDataService } from '@services/data/user-data.service';
import { Observable } from 'rxjs';
import { UiTypeaheadComponent } from '../typeahead/ui-typeahead.component';

@Component({
   selector: 'regor-ui-user-search',
   template: `
      <regor-ui-typeahead
         [search]="search"
         [itemTemplate]="userTemplate"
         [icon]="['fas', 'user']"
         [placeholder]="placeholder()"
         [limit]="10"
         [debounceMs]="500"
         (selected)="userSelected.emit($event)"
      />
      <ng-template #userTemplate let-model="item">
         <div class="ui-typeahead-match">
            @if (model.status !== 'DELETED') {
               <img
                  class="ui-typeahead-match__avatar"
                  [regorProfilePicture]="model.lastKnownNames.userName"
                  pictureTarget="SRC"
                  [alt]="model.lastKnownNames.userName"
               />
            } @else {
               <span class="ui-typeahead-match__avatar ui-typeahead-match__avatar--deleted">
                  <fa-icon [icon]="['fas', 'skull-crossbones']" />
               </span>
            }
            <span class="ui-typeahead-match__texts">
               <span class="ui-typeahead-match__title">
                  @if (model.customName) {
                     {{ model.customName }}
                  } @else {
                     {{ model.lastKnownNames.displayName }} ({{ model.lastKnownNames.userName }})
                  }
               </span>
               <span class="ui-typeahead-match__sub">
                  {{ model.userId }}
                  @if (model.customName) {
                     · {{ model.lastKnownNames.displayName }} ({{ model.lastKnownNames.userName }})
                  }
               </span>
            </span>
         </div>
      </ng-template>
   `,
   styles: [':host { display: block; min-width: 0; }'],
   imports: [FaIconComponent, UiTypeaheadComponent, ProfilePictureDirective],
})
export class UiUserSearchComponent {
   private userDataService = inject(UserDataService);

   // #region Properties (2)

   public readonly placeholder = input('Felhasználó keresése');
   public readonly userSelected = output<User>();

   // #endregion Properties (2)

   public readonly search = (term: string): Observable<User[]> =>
      this.userDataService.searchUserCache(term, 5);
}
