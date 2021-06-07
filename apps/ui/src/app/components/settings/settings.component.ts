import { Component, OnInit } from '@angular/core';
import { IFirebaseEntity } from '@app/interfaces';
import { LocalPersistenceService } from '@services/local-persistence.service';
import { MessagingService } from '@services/messaging.service';
import { ServiceWorkerService } from '@services/service-worker.service';
import { TimezoneService } from '@services/timezone.service';
import { ToastrService } from 'ngx-toastr';
import { from, of } from 'rxjs';
import { createMonitor, monitor } from 'rxjs-stream-monitor';
import { mergeMap } from 'rxjs/operators';

import { FirebaseDataService } from './../../services/data/firebase-data.service';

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

   // #endregion Properties (6)

   // #region Constructors (1)

   constructor(
      private firebaseDataService: FirebaseDataService,
      private messagingService: MessagingService,
      public swService: ServiceWorkerService,
      public localPersistenceService: LocalPersistenceService,
      private timezoneService: TimezoneService,
      private toastr: ToastrService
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
      this.localPersistenceService.clearLastCheckedUsers();
      this.toastr.info('A legutoljára megtekintett felhasználók adatai törölve.', 'Lokálisan tárolt adatok');
   }

   public async disablePushNotifications() {
      if (this.fcmToken != null) {
         const token = this.fcmToken;
         this.fcmToken = null;
         await this.firebaseDataService.deleteFirebaseRegistration(token).toPromise();
         await this.swService.unRegisterFirebaseService();
         await this.checkRegistrationStatus();
         location.reload();
      }
   }

   public async enablePushNotifications() {
      const getFcm = from(this.messagingService.getPermissionAndUpdate());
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
            monitor(this.streamMonitor)
         )
         .subscribe();
   }

   public async ngOnInit() {
      this.serviceWorkerRegistered = await this.swService.isFirebaseServiceRegistered();
      if (this.serviceWorkerRegistered) {
         this.fcmToken = await this.messagingService.getPermissionAndUpdate();
         if (this.fcmToken) {
            this.fcmSettings = await this.firebaseDataService
               .getFirebaseRegistration(this.fcmToken)
               .toPromise();
         }
      }
   }

   public saveNotificationSettings() {
      if (this.fcmSettings) {
         this.firebaseDataService.putFirebaseRegistration(this.fcmSettings).subscribe(
            () => alert('Beállítások mentve'),
            () => alert('Hiba a mentéskor!')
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
         this.serviceWorkerRegistered = await this.swService.isFirebaseServiceRegistered();
         if (this.serviceWorkerRegistered) {
            this.fcmSettings = await this.firebaseDataService
               .getFirebaseRegistration(this.fcmToken)
               .toPromise();
         } else {
            this.fcmSettings = null;
         }
      }
   }

   // #endregion Private Methods (1)
}
