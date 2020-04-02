import { Injectable } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { Observable, throwError } from 'rxjs';
import { catchError, tap } from 'rxjs/operators';

import { IUser } from '../interfaces';
import { BackendService } from './backend.service';
import { UserDataService } from './data/user-data.service';

@Injectable({
   providedIn: 'root'
})
export class UserManagementService {
   // #region Constructors (1)

   constructor(
      private backendService: BackendService,
      private userDataService: UserDataService,
      private toastr: ToastrService
   ) {}

   // #endregion Constructors (1)

   // #region Public Methods (4)

   public addUserToWatchList(userId: string): Observable<IUser> {
      return this.userDataService.watchUser(userId).pipe(
         catchError(error => {
            this.toastr.error(
               error.status === 500
                  ? 'A falhasználó már a figyeltek között szerepel!'
                  : this.formatError(error),
               'Figyelési listához adás sikertelen!'
            );
            return throwError(error);
         }),
         tap(result =>
            this.toastr.success('Felhasználó a figyeltekhez adva!', result.lastKnownNames.displayName)
         )
      );
   }

   public blockUser(userId: string): Observable<IUser> {
      return this.userDataService.blockUser(userId).pipe(
         catchError(error => {
            this.toastr.error(this.formatError(error), 'Blokkolás sikertelen!');
            return throwError(error);
         }),
         tap(result =>
            this.toastr.success('Felhasználó blokkolva!', result ? result.lastKnownNames.displayName : '')
         )
      );
   }

   public removeUserFromWatchList(userId: string): Observable<IUser> {
      return this.userDataService.unwatchUser(userId).pipe(
         catchError(error => {
            this.toastr.error(this.formatError(error), 'Figyelési listáról törlés sikertelen!');
            return throwError(error);
         }),
         tap(result =>
            this.toastr.success(
               'Felhasználó eltávolítva a figyelési listáról!',
               result ? result.lastKnownNames.displayName : ''
            )
         )
      );
   }

   public unblockUser(userId: string): Observable<IUser> {
      return this.userDataService.unblockUser(userId).pipe(
         catchError(error => {
            this.toastr.error(this.formatError(error), 'Blokkolás feloldása sikertelen!');
            return throwError(error);
         }),
         tap(result => this.toastr.success('Blokkolás feloldva!', result.lastKnownNames.displayName))
      );
   }

   // #endregion Public Methods (4)

   // #region Private Methods (1)

   private formatError(error): string {
      let errorMessage = '';
      if (error.message) {
         errorMessage += error.message;
      }
      if (error.error) {
         errorMessage += ` (${error.error})`;
      }
      return errorMessage ? errorMessage : 'Ismeretlen hiba';
   }

   // #endregion Private Methods (1)
}
