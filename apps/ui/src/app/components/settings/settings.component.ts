import { Component, OnInit, inject, signal } from '@angular/core';

import { FirebaseEntity } from '@app/types/firebase.type';
import { FirebaseService } from '@services/firebase.service';
import { TimezoneService } from '@services/timezone.service';
import { ToastService } from '@services/toast.service';
import { BuildInfoService, type BuildInfo } from '@services/build-info.service';
import { from, lastValueFrom, of } from 'rxjs';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { mergeMap } from 'rxjs/operators';

import { FirebaseDataService } from './../../services/data/firebase-data.service';
import { Store } from '@ngxs/store';
import { ClearUsers } from '@app/store/user/user.actions';
import { UserState } from '@app/store/user/user.state';
import { SpeechState } from '../../store/speech/speech.state';
import {
   SetPitch,
   SetRate,
   ToggleSpellCommentTime,
   ToggleSpellAuthor,
} from '../../store/speech/speech.actions';
import { GenericState } from '../../store/generic/generic.state';
import { ToggleDerefererForDisqus, ToggleDerefererForExternal } from '../../store/generic/generic.actions';
import { SettingsState } from '../../store/settings/settings.state';
import {
   ToggleAnimatedImages,
   ToggleStatBulkToggles,
   ToggleSunTimes,
} from '../../store/settings/settings.actions';
import { ToggleComponent } from '../toggle/toggle.component';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { RangeSelectorComponent } from '../range-selector/range-selector.component';
import { FormsModule } from '@angular/forms';
import { UiButtonComponent } from '../ui/button/ui-button.component';

@Component({
   selector: 'regor-settings',
   templateUrl: './settings.component.html',
   styleUrls: ['./settings.component.scss'],
   imports: [ToggleComponent, RangeSelectorComponent, FormsModule, UiButtonComponent],
})
export class SettingsComponent implements OnInit {
   private readonly firebaseDataService = inject(FirebaseDataService);
   readonly firebaseService = inject(FirebaseService);
   private readonly timezoneService = inject(TimezoneService);
   private readonly toastr = inject(ToastService);
   private readonly store = inject(Store);
   private readonly buildInfoService = inject(BuildInfoService);

   // #region Properties (6)

   public buildVersion = signal<string>('');
   public fcmSettings: FirebaseEntity | null;
   public fcmToken: string | null = null;
   public lastCommit = signal<Partial<BuildInfo['gitCommit']>>({});

   public readonly serviceWorkerRegistered = signal(false);
   public testSpeechValue = 'Dolgozni, termelni, szolgáltatni!';
   public streamMonitor = createMonitorSignal();

   public lastCheckedUsers = this.store.selectSignal(UserState.getUsers);
   public pitch = this.store.selectSignal(SpeechState.getPitch);
   public rate = this.store.selectSignal(SpeechState.getRate);
   public spellAuthor = this.store.selectSignal(SpeechState.getSpellAuthor);
   public spellCommentTime = this.store.selectSignal(SpeechState.getSpellCommentTime);
   public disqusDereferer = this.store.selectSignal(GenericState.getDisqusDereferer);
   public externalDereferer = this.store.selectSignal(GenericState.getExternalDereferer);
   public animatedImagesEnabled = this.store.selectSignal(SettingsState.getAnimatedImagesEnabled);
   public statBulkTogglesEnabled = this.store.selectSignal(SettingsState.getStatBulkTogglesEnabled);
   public sunTimesEnabled = this.store.selectSignal(SettingsState.getSunTimesEnabled);

   // #endregion Properties (6)

   // #region Constructors (1)

   constructor() {}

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

   public toggleSpellAuthor() {
      this.store.dispatch(new ToggleSpellAuthor());
   }

   public toggleSpellCommentTime() {
      this.store.dispatch(new ToggleSpellCommentTime());
   }

   public toggleDisqusDereferer() {
      this.store.dispatch(new ToggleDerefererForDisqus());
   }

   public toggleExternalDereferer() {
      this.store.dispatch(new ToggleDerefererForExternal());
   }

   public toggleAnimatedImages() {
      this.store.dispatch(new ToggleAnimatedImages());
   }

   public toggleStatBulkToggles() {
      this.store.dispatch(new ToggleStatBulkToggles());
   }

   public toggleSunTimes() {
      this.store.dispatch(new ToggleSunTimes());
   }

   public togglePushNotifications() {
      if (this.serviceWorkerRegistered()) {
         this.disablePushNotifications();
      } else {
         this.enablePushNotifications();
      }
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
                       },
                    })
                  : of(null);
            }),
            mergeMap((_) => from(this.checkRegistrationStatus())),
            monitorSignal(this.streamMonitor),
         )
         .subscribe();
   }

   public async ngOnInit() {
      const buildInfo = this.buildInfoService.getBuildInfo();
      this.buildVersion.set(`${buildInfo.platform}, ${buildInfo.arch}, ${buildInfo.buildDate}`);
      this.lastCommit.set(buildInfo.gitCommit);

      this.serviceWorkerRegistered.set(await this.firebaseService.isFirebaseServiceRegistered());
      if (this.serviceWorkerRegistered()) {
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

   public toggleRegoringNotifications() {
      if (this.fcmSettings) {
         this.fcmSettings.properties.notifyRegoring = !this.fcmSettings.properties.notifyRegoring;
      }
   }

   public setPitch(value: number) {
      this.store.dispatch(new SetPitch(value));
   }

   public setRate(value: number) {
      this.store.dispatch(new SetRate(value));
   }

   public testSpeech() {
      if (speechSynthesis.speaking) {
         speechSynthesis.cancel();
      }
      const utterance = new SpeechSynthesisUtterance(this.testSpeechValue);
      const pitch = this.store.selectSnapshot(SpeechState.getPitch);
      const rate = this.store.selectSnapshot(SpeechState.getRate);

      utterance.pitch = pitch;
      utterance.rate = rate;
      utterance.lang = 'hu-HU';
      speechSynthesis.speak(utterance);
   }
   // #endregion Public Methods (8)

   // #region Private Methods (1)

   private async checkRegistrationStatus() {
      if (this.fcmToken) {
         this.serviceWorkerRegistered.set(await this.firebaseService.isFirebaseServiceRegistered());
         if (this.serviceWorkerRegistered()) {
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
