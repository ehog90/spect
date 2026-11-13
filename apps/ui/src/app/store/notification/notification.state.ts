import { Injectable, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Action, Selector, State, StateContext } from '@ngxs/store';
import { FirebaseDataService } from '@services/data/firebase-data.service';
import { FirebaseService } from '@services/firebase.service';
import { ToastService } from '@services/toast.service';
import { lastValueFrom } from 'rxjs';
import { toNotificationErrorInfo } from '@app/helpers/notification-error.helper';
import { NotificationStateModel } from './notification.model';
import * as notificationActions from './notification.actions';

@State<NotificationStateModel>({
   name: 'notification',
   defaults: {
      status: 'UNKNOWN',
      registrationId: null,
      error: null,
   },
})
@Injectable()
export class NotificationState {
   private readonly firebaseService = inject(FirebaseService);
   private readonly firebaseDataService = inject(FirebaseDataService);
   private readonly toastr = inject(ToastService);

   // #region Public Static Methods (4)

   @Selector([NotificationState])
   public static getStatus(state: NotificationStateModel) {
      return state.status;
   }

   @Selector([NotificationState])
   public static getRegistrationId(state: NotificationStateModel) {
      return state.registrationId;
   }

   @Selector([NotificationState])
   public static getError(state: NotificationStateModel) {
      return state.error;
   }

   // An expired registration still has an active service worker, so it can be switched off.
   @Selector([NotificationState])
   public static isEnabled(state: NotificationStateModel) {
      return state.status === 'ENABLED' || state.status === 'EXPIRED';
   }

   // #endregion Public Static Methods (4)

   // #region Public Methods (3)

   @Action(notificationActions.RefreshNotificationStatus)
   public async refreshStatus({ patchState }: StateContext<NotificationStateModel>) {
      try {
         if (!(await this.firebaseService.isFirebaseServiceRegistered())) {
            patchState({ status: 'DISABLED', registrationId: null, error: null });
            return;
         }
         const registrationId = await this.firebaseService.getFirebasePermissionAndUpdate();
         patchState({ registrationId });
         try {
            await lastValueFrom(this.firebaseDataService.touchFirebaseRegistration(registrationId));
            patchState({ status: 'ENABLED', error: null });
         } catch (err) {
            const error = toNotificationErrorInfo(err);
            patchState({ status: error.code === 'REGISTRATION_EXPIRED' ? 'EXPIRED' : 'ERROR', error });
         }
      } catch (err) {
         patchState({ status: 'ERROR', registrationId: null, error: toNotificationErrorInfo(err) });
      }
   }

   @Action(notificationActions.EnableNotifications)
   public async enable({ patchState }: StateContext<NotificationStateModel>) {
      try {
         const registrationId = await this.firebaseService.getFirebasePermissionAndUpdate();
         await lastValueFrom(
            this.firebaseDataService.putFirebaseRegistration({
               registrationId,
               properties: { notifyRegoring: true },
            }),
         );
         patchState({ status: 'ENABLED', registrationId, error: null });
      } catch (err) {
         this.reportActionError(err, patchState);
      }
   }

   @Action(notificationActions.DisableNotifications)
   public async disable({ getState, patchState }: StateContext<NotificationStateModel>) {
      const { registrationId } = getState();
      try {
         if (registrationId) {
            try {
               await lastValueFrom(this.firebaseDataService.deleteFirebaseRegistration(registrationId));
            } catch (err) {
               // Already removed on the server: nothing left to delete.
               if (!(err instanceof HttpErrorResponse && err.status === 404)) {
                  throw err;
               }
            }
         }
         await this.firebaseService.unRegisterFirebaseService();
         patchState({ status: 'DISABLED', registrationId: null, error: null });
      } catch (err) {
         this.reportActionError(err, patchState);
      }
   }

   // #endregion Public Methods (3)

   private reportActionError(err: unknown, patchState: StateContext<NotificationStateModel>['patchState']) {
      const error = toNotificationErrorInfo(err);
      patchState({ status: 'ERROR', registrationId: null, error });
      // HTTP errors are already reported as toasts by the data service.
      if (!(err instanceof HttpErrorResponse)) {
         this.toastr.error(error.message, 'Értesítések');
      }
   }
}
