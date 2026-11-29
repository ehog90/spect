import { Injectable, inject } from '@angular/core';
import { ToastService } from '@services/toast.service';
import { Observable, throwError } from 'rxjs';
import { catchError, tap } from 'rxjs/operators';

import { DisqusBlockType, User } from '@app/types/user.type';
import { BackendService } from './backend.service';
import { UserDataService } from './data/user-data.service';

@Injectable({
   providedIn: 'root',
})
export class UserManagementService {
   private backendService = inject(BackendService);
   private userDataService = inject(UserDataService);
   private toastr = inject(ToastService);

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (4)

   public blockUser(userId: string): Observable<User> {
      return this.userDataService.blockUser(userId).pipe(
         catchError((error) => {
            this.toastr.error(this.formatError(error), 'Blokkolás sikertelen!');
            return throwError(error);
         }),
         tap((result) =>
            this.toastr.success('Felhasználó blokkolva!', result ? result.lastKnownNames.displayName : ''),
         ),
      );
   }

   public setDisqusBlock(userId: string, type: DisqusBlockType): Observable<User> {
      return this.userDataService.setDisqusBlock(userId, type).pipe(
         catchError((error) => {
            this.toastr.error(this.formatError(error), 'Blokkolás sikertelen!');
            return throwError(error);
         }),
         tap((result) =>
            this.toastr.success('Felhasználó blokkolva!', result ? result.lastKnownNames.displayName : ''),
         ),
      );
   }

   public unblockUser(userId: string): Observable<User> {
      return this.userDataService.unblockUser(userId).pipe(
         catchError((error) => {
            this.toastr.error(this.formatError(error), 'Blokkolás feloldása sikertelen!');
            return throwError(error);
         }),
         tap((result) => this.toastr.success('Blokkolás feloldva!', result.lastKnownNames.displayName)),
      );
   }

   public removeDisqusBlock(userId: string): Observable<User> {
      return this.userDataService.removeDisqusBlock(userId).pipe(
         catchError((error) => {
            this.toastr.error(this.formatError(error), 'Blokkolás feloldása sikertelen!');
            return throwError(error);
         }),
         tap((result) => this.toastr.success('Blokkolás feloldva!', result.lastKnownNames.displayName)),
      );
   }

   public flagbotUser(userId: string): Observable<User> {
      return this.userDataService.flagbotUser(userId).pipe(
         catchError((error) => {
            this.toastr.error(this.formatError(error), 'Flagbot beállítása sikertelen!');
            return throwError(error);
         }),
         tap((result) =>
            this.toastr.success('Flagbotok beállítva!', result ? result.lastKnownNames.displayName : ''),
         ),
      );
   }

   public unFlagbotUser(userId: string): Observable<User> {
      return this.userDataService.unflagbotUser(userId).pipe(
         catchError((error) => {
            this.toastr.error(this.formatError(error), 'Flagbot levétele sikertelen!');
            return throwError(error);
         }),
         tap((result) => this.toastr.success('Flagbotok levéve!', result.lastKnownNames.displayName)),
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
