import { Component, Input, OnChanges, SimpleChanges, inject, output } from '@angular/core';
import { IUser } from '@app/interfaces';
import { UserDataService } from '@services/data/user-data.service';
import { ProfilePictureDirective } from '../../../directives/profile-picture.directive';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';

@Component({
   selector: 'regor-user-header',
   template: `
      @if (userStatus) {
         <div
            class="card-header"
            [class.deleted]="isDeleted"
            [class.alive]="!isDeleted"
            [regorProfilePicture]="userStatus?.lastKnownNames?.userName"
            [pictureEnabled]="!isDeleted"
            pictureTarget="BG"
         >
            <div class="d-flex flex-column align-items-center p-1 p-md-2">
               @if (!isDeleted) {
                  <img
                     class="img-fluid rounded-circle avatar"
                     [regorProfilePicture]="userStatus?.lastKnownNames?.userName"
                     pictureTarget="SRC"
                     [alt]="userStatus?.lastKnownNames?.displayName"
                  />
               }
               @if (userStatus?.customName) {
                  <h2 class="spect-text-on-pic mt-1 mb-1">
                     <a (click)="headerClick.emit(true)">{{ userStatus?.customName }}</a>
                  </h2>
               }
               <h2 class="spect-text-on-pic mt-1 mb-1" [class.smaller]="userStatus?.customName">
                  <a (click)="headerClick.emit(true)">{{ userStatus?.lastKnownNames?.displayName }}</a>
               </h2>
               @if (userStatus?.about) {
                  <h5 class="spect-text-on-pic mb-1 mt-1 font-italic font-weight-light">
                     {{ userStatus?.about }}
                  </h5>
               }
               @if (isDeleted) {
                  <span class="badge rounded-pill spect-badge-outer watched">
                     <fa-icon [icon]="['fas', 'skull-crossbones']" class="me-1"></fa-icon>TÖRÖLT
                  </span>
               }
            </div>
         </div>
      }
   `,
   styleUrls: ['./user-header.component.scss'],
   standalone: true,
   imports: [ProfilePictureDirective, FaIconComponent],
})
export class UserHeaderComponent implements OnChanges {
   userDataService = inject(UserDataService);

   // #region Properties (3)

   // #endregion Public Methods (1)
   public headerClick = output<boolean>();
   @Input()
   public userId: string | null;
   @Input()
   public userStatus: IUser | null;

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Accessors (2)

   public get isDeleted() {
      return this.userStatus ? this.userStatus.status === 'DELETED' : false;
   }

   // #endregion Public Accessors (2)

   // #region Public Methods (1)

   public ngOnChanges(changes: SimpleChanges): void {
      if (this.userId) {
         this.userDataService
            .getUserData(this.userId, false, false, false)
            .subscribe((x) => (this.userStatus = x));
      }
   }

   // #endregion Public Methods (1)
}
