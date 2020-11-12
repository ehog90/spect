import { Component, OnInit } from '@angular/core';
import { IFirebaseEntity } from '@app/interfaces';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { BackendService } from '@services/backend.service';
import { LocalPersistenceService } from '@services/local-persistence.service';
import { MessagingService } from '@services/messaging.service';
import { ServiceWorkerService } from '@services/service-worker.service';
import { TimezoneService } from '@services/timezone.service';
import { ToastrService } from 'ngx-toastr';
import { from, of } from 'rxjs';
import { mergeMap } from 'rxjs/operators';

@Component({
   selector: 'regor-settings',
   templateUrl: './settings.component.html',
   styleUrls: ['./settings.component.scss'],
})
export class SettingsComponent implements OnInit {
   // #region Properties (4)

   public fcmSettings: IFirebaseEntity | null;
   public fcmToken: string | null = null;
   public serviceWorkerRegistered = false;
   public streamMonitor = createMonitor();
   public buildVersion = '_--_-__BUILD__-_--_';
   public lastCommit = {
      subject: '_--_-__LAST_COMMIT_SUBJECT__-_--_',
      hash: '_--_-__LAST_COMMIT_HASH__-_--_',
      time: '_--_-__LAST_COMMIT_TIME__-_--_',
   };

   // #endregion Properties (4)

   // #region Constructors (1)

   constructor(
      private backendService: BackendService,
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

   // #region Public Methods (6)

   public clearKeywords() {
      this.localPersistenceService.clearKeywords();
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
         await this.backendService.deleteFirebaseRegistration(token).toPromise();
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
                  ? this.backendService.putFirebaseRegistration({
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
            this.fcmSettings = await this.backendService.getFirebaseRegistration(this.fcmToken).toPromise();
         }
      }
   }

   public toggleRegoringNotifications() {
      if (this.fcmSettings) {
         this.fcmSettings.properties.notifyRegoring = !this.fcmSettings.properties.notifyRegoring;
      }
   }

   public togglePasteNotifications() {
      if (this.fcmSettings) {
         this.fcmSettings.properties.notifyPastes = !this.fcmSettings.properties.notifyPastes;
      }
   }

   public saveNotificationSettings() {
      if (this.fcmSettings) {
         this.backendService.putFirebaseRegistration(this.fcmSettings).subscribe(
            () => alert('Beállítások mentve'),
            () => alert('Hiba a mentéskor!')
         );
      }
   }

   // #endregion Public Methods (6)

   // #region Private Methods (1)

   private async checkRegistrationStatus() {
      if (this.fcmToken) {
         this.serviceWorkerRegistered = await this.swService.isFirebaseServiceRegistered();
         if (this.serviceWorkerRegistered) {
            this.fcmSettings = await this.backendService.getFirebaseRegistration(this.fcmToken).toPromise();
         } else {
            this.fcmSettings = null;
         }
      }
   }

   // #endregion Private Methods (1)
}
