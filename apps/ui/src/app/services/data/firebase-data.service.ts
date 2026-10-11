import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { IFirebaseCheckingResult, IFirebaseEntity } from '@app/interfaces';
import { defaultHttpErrorHandlingToastr } from '@rx/toastr-http-error-handler';
import { ToastService } from '@services/toast.service';
import { Observable } from 'rxjs';

@Injectable({
   providedIn: 'root',
})
export class FirebaseDataService {
   private http = inject(HttpClient);
   private toastr = inject(ToastService);

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (4)

   public deleteFirebaseRegistration(regId: string): Observable<IFirebaseEntity> {
      return this.http
         .delete<IFirebaseEntity>(`/api/firebase/registration/${regId}`)
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getFirebaseRegistration(regId: string): Observable<IFirebaseEntity> {
      return this.http
         .get<IFirebaseEntity>(`/api/firebase/registration/${regId}`)
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public putFirebaseRegistration(firebaseEntity: IFirebaseEntity): Observable<IFirebaseEntity> {
      return this.http
         .put<any>(`/api/firebase/registration`, firebaseEntity)
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public touchFirebaseRegistration(regId: string): Observable<IFirebaseCheckingResult> {
      return this.http
         .put<IFirebaseCheckingResult>(`/api/firebase/registration/${regId}`, {})
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   // #endregion Public Methods (4)
}
