import { Component, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { User } from '@app/types/user.type';
import { UserDataService } from '@services/data/user-data.service';
import { AvatarImageDirective } from '../../../directives/avatar-image.directive';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { distinctUntilChanged, of, startWith, switchMap } from 'rxjs';

@Component({
   selector: 'regor-user-header',
   template: `
      @if (displayedUserStatus(); as user) {
         <div
            class="user-header"
            [class.deleted]="isDeleted()"
            [class.tinted]="palette()"
            [style.--header-dark]="palette()?.dark"
            [style.--header-light]="palette()?.light"
            [style.background-image]="backgroundImage()"
         >
            <!-- Decorative: the readable name is the heading below. -->
            <span class="watermark" aria-hidden="true" [style.--name-length]="primaryName().length">{{
               primaryName()
            }}</span>
            <div class="user-header-content">
               <a
                  class="avatar-link"
                  [routerLink]="['/cadre-sheet', user.userId]"
                  [attr.aria-label]="                  'Káderlap megnyitása: ' + primaryName()"
                                    title="Káderlap megnyitása"
                  (click)="headerClick.emit(true)"
               >
                  @if (isDeleted()) {
                     <span class="avatar avatar-deleted"
                        ><fa-icon [icon]="['fas', 'skull-crossbones']"
                     /></span>
                  } @else {
                     <img class="avatar" alt="" [regorAvatar]="user.lastKnownNames?.userName" />
                  }
               </a>
               <div class="user-details">
                  @if (user.customName) {
                     <h2 class="custom-name">{{ user.customName }}</h2>
                  }
                  <h2 class="display-name" [class.smaller]="user.customName">
                     {{ user.lastKnownNames?.displayName }}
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
      } @else if (userId()) {
         <div class="user-header-skeleton" aria-hidden="true">
            <div class="uh-sk-avatar"></div>
            <div class="uh-sk-lines">
               <div class="uh-sk-line" style="width: 58%"></div>
               <div class="uh-sk-line uh-sk-line-sm" style="width: 37%"></div>
            </div>
         </div>
      }
   `,
   styleUrl: './user-header.component.scss',
   imports: [AvatarImageDirective, FaIconComponent, RouterLink],
})
export class UserHeaderComponent {
   private readonly userDataService = inject(UserDataService);
   private readonly fetchedUserStatus = signal<User | null>(null);

   readonly headerClick = output<boolean>();
   readonly userId = input<string | null>(null);
   readonly userStatus = input<User | null>(null);
   readonly displayedUserStatus = computed(() => this.fetchedUserStatus() ?? this.userStatus());
   readonly isDeleted = computed(() => this.displayedUserStatus()?.status === 'DELETED');
   protected readonly primaryName = computed(() => {
      const user = this.displayedUserStatus();
      return user?.customName || user?.lastKnownNames?.displayName || '';
   });

   protected readonly avatar = viewChild(AvatarImageDirective);
   /** The backdrop reuses the avatar's (lazily resolved) URL, so it loads with it and comes from cache. */
   protected readonly backgroundImage = computed(() => {
      const src = this.avatar()?.src();
      return src ? `url("${src}")` : null;
   });
   /** Null until the avatar has loaded (or for deleted users); the cadre sheet tints itself from it. */
   readonly palette = computed(() =>
      !this.isDeleted() && this.avatar()?.loaded() ? (this.avatar()?.palette() ?? null) : null,
   );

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
