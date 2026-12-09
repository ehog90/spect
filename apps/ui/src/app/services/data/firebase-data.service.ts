import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { FirebaseCheckingResult, FirebaseEntity } from '@app/types/firebase.type';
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

   public deleteFirebaseRegistration(regId: string): Observable<FirebaseEntity> {
      return this.http
         .delete<FirebaseEntity>(`/api/firebase/registration/${regId}`)
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getFirebaseRegistration(regId: string): Observable<FirebaseEntity> {
      return this.http
         .get<FirebaseEntity>(`/api/firebase/registration/${regId}`)
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public putFirebaseRegistration(firebaseEntity: FirebaseEntity): Observable<FirebaseEntity> {
      return this.http
         .put<any>(`/api/firebase/registration`, firebaseEntity)
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public touchFirebaseRegistration(regId: string): Observable<FirebaseCheckingResult> {
      return this.http
         .put<FirebaseCheckingResult>(`/api/firebase/registration/${regId}`, {})
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   // #endregion Public Methods (4)
}
