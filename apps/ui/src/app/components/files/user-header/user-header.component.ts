import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { IUser } from '@app/interfaces';
import { UserDataService } from '@services/data/user-data.service';
import { ProfilePictureDirective } from '../../../directives/profile-picture.directive';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { distinctUntilChanged, of, startWith, switchMap } from 'rxjs';

@Component({
   selector: 'regor-user-header',
   template: `
      @if (displayedUserStatus(); as user) {
         <div
            class="user-header"
            [class.deleted]="isDeleted()"
            [regorProfilePicture]="user.lastKnownNames?.userName"
            [pictureEnabled]="!isDeleted()"
            pictureTarget="BG"
         >
            <div class="user-header-content">
               @if (!isDeleted()) {
                  <img
                     class="avatar"
                     [regorProfilePicture]="user.lastKnownNames?.userName"
                     pictureTarget="SRC"
                     [alt]="user.lastKnownNames?.displayName"
                  />
               }
               <div class="user-details">
                  @if (user.customName) {
                     <h2 class="custom-name">
                        <button type="button" class="name-action" (click)="headerClick.emit(true)">
                           {{ user.customName }}
                        </button>
                     </h2>
                  }
                  <h2 class="display-name" [class.smaller]="user.customName">
                     <button type="button" class="name-action" (click)="headerClick.emit(true)">
                        {{ user.lastKnownNames?.displayName }}
                     </button>
                  </h2>
                  @if (user.about) {
                     <p class="about">
                        {{ user.about }}
                     </p>
                  }
                  @if (isDeleted()) {
                     <span class="deleted-badge">
                        <fa-icon [icon]="['fas', 'skull-crossbones']" />TÖRÖLT
                     </span>
                  }
               </div>
            </div>
         </div>
      }
   `,
   styleUrl: './user-header.component.scss',
   imports: [ProfilePictureDirective, FaIconComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserHeaderComponent {
   private readonly userDataService = inject(UserDataService);
   private readonly fetchedUserStatus = signal<IUser | null>(null);

   readonly headerClick = output<boolean>();
   readonly userId = input<string | null>(null);
   readonly userStatus = input<IUser | null>(null);
   readonly displayedUserStatus = computed(() => this.fetchedUserStatus() ?? this.userStatus());
   readonly isDeleted = computed(() => this.displayedUserStatus()?.status === 'DELETED');

   constructor() {
      toObservable(this.userId)
         .pipe(
            distinctUntilChanged(),
            switchMap((userId) =>
               userId
                  ? this.userDataService.getUserData(userId, false, false, false).pipe(startWith(null))
                  : of(null),
            ),
            takeUntilDestroyed(),
         )
         .subscribe((userStatus) => this.fetchedUserStatus.set(userStatus));
   }
}
