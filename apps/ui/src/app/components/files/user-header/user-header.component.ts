import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { IUser } from '@app/interfaces';
import { UserDataService } from '@services/data/user-data.service';
import { ProfilePictureDirective } from '../../../directives/profile-picture.directive';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';

@Component({
   selector: 'regor-user-header',
   templateUrl: './user-header.component.html',
   styleUrls: ['./user-header.component.scss'],
   standalone: true,
   imports: [ProfilePictureDirective, FaIconComponent],
})
export class UserHeaderComponent implements OnChanges {
   userDataService = inject(UserDataService);

   // #region Properties (3)

   @Output()
   public headerClick = new EventEmitter();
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
