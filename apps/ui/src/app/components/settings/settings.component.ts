import { Component, OnInit } from '@angular/core';
import { IFirebaseEntity, IUserNameWithId } from '@app/interfaces';
import { FirebaseService } from '@services/firebase.service';
import { TimezoneService } from '@services/timezone.service';
import { ToastrService } from 'ngx-toastr';
import { Observable, from, lastValueFrom, of } from 'rxjs';
import { createMonitor, monitor } from 'rxjs-stream-monitor';
import { mergeMap } from 'rxjs/operators';

import { FirebaseDataService } from './../../services/data/firebase-data.service';
import { Select, Store } from '@ngxs/store';
import { ClearUsers } from '@app/store/user/user.actions';
import { UserState } from '@app/store/user/user.state';

@Component({
   selector: 'regor-settings',
   templateUrl: './settings.component.html',
   styleUrls: ['./settings.component.scss'],
})
export class SettingsComponent implements OnInit {
   // #region Properties (6)

   public buildVersion = '_--_-__BUILD__-_--_';
   public fcmSettings: IFirebaseEntity | null;
   public fcmToken: string | null = null;
   public lastCommit = {
      subject: '_--_-__LAST_COMMIT_SUBJECT__-_--_',
      hash: '_--_-__LAST_COMMIT_HASH__-_--_',
      time: '_--_-__LAST_COMMIT_TIME__-_--_',
   };
   public serviceWorkerRegistered = false;
   public streamMonitor = createMonitor();

   @Select(UserState.getUsers)
   public lastCheckedUsers$: Observable<IUserNameWithId[]>;

   // #endregion Properties (6)

   // #region Constructors (1)

   constructor(
      private readonly firebaseDataService: FirebaseDataService,
      public readonly firebaseService: FirebaseService,
      private readonly timezoneService: TimezoneService,
      private readonly toastr: ToastrService,
      private readonly store: Store,
   ) {}

   // #endregion Constructors (1)

   // #region Public Accessors (1)

   public get ianaTimeZoneId(): string {
      return this.timezoneService.resolveCurrentTimezone();
   }

   // #endregion Public Accessors (1)

   // #region Public Methods (8)

   public clearKeywords() {
      this.toastr.info('A komment-keresési kulcsszavak törölve.', 'Lokálisan tárolt adatok');
   }

   public clearLastCheckedUsers() {
      this.store.dispatch(new ClearUsers());
      this.toastr.info('A legutoljára megtekintett felhasználók adatai törölve.', 'Lokálisan tárolt adatok');
   }

   public async disablePushNotifications() {
      if (this.fcmToken != null) {
         const token = this.fcmToken;
         this.fcmToken = null;
         await lastValueFrom(this.firebaseDataService.deleteFirebaseRegistration(token));
         await this.firebaseService.unRegisterFirebaseService();
         await this.checkRegistrationStatus();
         location.reload();
      }
   }

   public async enablePushNotifications() {
      const getFcm = from(this.firebaseService.getFirebasePermissionAndUpdate());
      getFcm
         .pipe(
            mergeMap((fcmToken) => {
               this.fcmToken = fcmToken;
               return fcmToken
                  ? this.firebaseDataService.putFirebaseRegistration({
                       registrationId: fcmToken,
                       properties: {
                          notifyRegoring: true,
                          notifyPastes: false,
                       },
                    })
                  : of(null);
            }),
            mergeMap((_) => from(this.checkRegistrationStatus())),
            monitor(this.streamMonitor),
         )
         .subscribe();
   }

   public async ngOnInit() {
      this.serviceWorkerRegistered = await this.firebaseService.isFirebaseServiceRegistered();
      if (this.serviceWorkerRegistered) {
         this.fcmToken = await this.firebaseService.getFirebasePermissionAndUpdate();
         if (this.fcmToken) {
            this.fcmSettings = await lastValueFrom(
               this.firebaseDataService.getFirebaseRegistration(this.fcmToken),
            );
         }
      }
   }

   public saveNotificationSettings() {
      if (this.fcmSettings) {
         this.firebaseDataService.putFirebaseRegistration(this.fcmSettings).subscribe(
            () => alert('Beállítások mentve'),
            () => alert('Hiba a mentéskor!'),
         );
      }
   }

   public togglePasteNotifications() {
      if (this.fcmSettings) {
         this.fcmSettings.properties.notifyPastes = !this.fcmSettings.properties.notifyPastes;
      }
   }

   public toggleRegoringNotifications() {
      if (this.fcmSettings) {
         this.fcmSettings.properties.notifyRegoring = !this.fcmSettings.properties.notifyRegoring;
      }
   }

   // #endregion Public Methods (8)

   // #region Private Methods (1)

   private async checkRegistrationStatus() {
      if (this.fcmToken) {
         this.serviceWorkerRegistered = await this.firebaseService.isFirebaseServiceRegistered();
         if (this.serviceWorkerRegistered) {
            this.fcmSettings = await lastValueFrom(
               this.firebaseDataService.getFirebaseRegistration(this.fcmToken),
            );
         } else {
            this.fcmSettings = null;
         }
      }
   }

   // #endregion Private Methods (1)
}
