import { Component, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';

import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { IconProp } from '@fortawesome/fontawesome-svg-core';
import { FirebaseEntity } from '@app/types/firebase.type';
import { NotificationStatus } from '@app/types/notification.type';
import { TimezoneService } from '@services/timezone.service';
import { ToastService } from '@services/toast.service';
import { BuildInfoService, type BuildInfo } from '@services/build-info.service';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';

import { FirebaseDataService } from './../../services/data/firebase-data.service';
import { Store } from '@ngxs/store';
import { ClearUsers } from '@app/store/user/user.actions';
import { UserState } from '@app/store/user/user.state';
import { NotificationState } from '@app/store/notification/notification.state';
import { DisableNotifications, EnableNotifications } from '@app/store/notification/notification.actions';
import { SpeechState } from '../../store/speech/speech.state';
import {
   SetPitch,
   SetRate,
   ToggleSpellCommentTime,
   ToggleSpellAuthor,
} from '../../store/speech/speech.actions';
import { GenericState } from '../../store/generic/generic.state';
import { ToggleDerefererForDisqus, ToggleDerefererForExternal } from '../../store/generic/generic.actions';
import { SettingsState, DEFAULT_SUN_LOCATION } from '../../store/settings/settings.state';
import {
   SetSunLocation,
   ToggleAnimatedImages,
   ToggleStatBulkToggles,
   ToggleSunTimes,
} from '../../store/settings/settings.actions';
import { GeoLocation } from '@app/types/location.type';
import { sunTimes } from '@app/utils/sun-times';
import { ToggleComponent } from '../toggle/toggle.component';
import { RangeSelectorComponent } from '../range-selector/range-selector.component';
import { FormsModule } from '@angular/forms';
import { UiAlertComponent } from '../ui/alert/ui-alert.component';
import { UiButtonComponent } from '../ui/button/ui-button.component';
import { UiMapPickerComponent } from '../ui/map-picker/ui-map-picker.component';

const clockFormat = new Intl.DateTimeFormat('hu-HU', { hour: '2-digit', minute: '2-digit' });

type NotificationBadge = {
   label: string;
   tone: 'neutral' | 'ok' | 'warning' | 'danger';
   icon: IconProp;
};

const notificationBadges: Record<NotificationStatus, NotificationBadge> = {
   UNKNOWN: { label: 'Ellenőrzés…', tone: 'neutral', icon: ['fas', 'bell'] },
   DISABLED: { label: 'Kikapcsolva', tone: 'neutral', icon: ['fas', 'bell-slash'] },
   ENABLED: { label: 'Bekapcsolva', tone: 'ok', icon: ['fas', 'bell'] },
   EXPIRED: { label: 'Lejárt', tone: 'warning', icon: ['fas', 'bell'] },
   ERROR: { label: 'Hiba', tone: 'danger', icon: ['fas', 'bell-slash'] },
};

@Component({
   selector: 'regor-settings',
   templateUrl: './settings.component.html',
   styleUrls: ['./settings.component.scss'],
   imports: [
      FaIconComponent,
      ToggleComponent,
      RangeSelectorComponent,
      FormsModule,
      UiAlertComponent,
      UiButtonComponent,
      UiMapPickerComponent,
   ],
})
export class SettingsComponent implements OnInit {
   private readonly firebaseDataService = inject(FirebaseDataService);
   private readonly timezoneService = inject(TimezoneService);
   private readonly toastr = inject(ToastService);
   private readonly store = inject(Store);
   private readonly buildInfoService = inject(BuildInfoService);

   // #region Properties (6)

   public buildVersion = signal<string>('');
   public fcmSettings: FirebaseEntity | null;
   public lastCommit = signal<Partial<BuildInfo['gitCommit']>>({});

   public readonly notificationEnabled = this.store.selectSignal(NotificationState.isEnabled);
   public readonly notificationError = this.store.selectSignal(NotificationState.getError);
   public readonly notificationStatus = this.store.selectSignal(NotificationState.getStatus);
   public readonly notificationBadge = computed(() => notificationBadges[this.notificationStatus()]);
   // The toggle stays locked while the notifications are in an error state; the retry button is the way out.
   public readonly notificationLocked = computed(() => this.notificationStatus() === 'ERROR');
   private readonly registrationId = this.store.selectSignal(NotificationState.getRegistrationId);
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
   public sunLocation = this.store.selectSignal(SettingsState.getSunLocation);
   public sunLocationIsDefault = computed(
      () =>
         this.sunLocation().lat === DEFAULT_SUN_LOCATION.lat &&
         this.sunLocation().lon === DEFAULT_SUN_LOCATION.lon,
   );
   public sunPreview = computed(() => {
      const { lat, lon } = this.sunLocation();
      const noon = new Date();
      noon.setHours(12, 0, 0, 0);
      const { sunrise, sunset } = sunTimes(noon, lat, lon);
      // Inside the polar circles there is no sunrise or sunset on some days.
      if (Number.isNaN(sunrise.valueOf()) || Number.isNaN(sunset.valueOf())) {
         return null;
      }
      return { sunrise: clockFormat.format(sunrise), sunset: clockFormat.format(sunset) };
   });

   // #endregion Properties (6)

   // #region Constructors (1)

   constructor() {
      effect(() => {
         const registrationId = this.registrationId();
         const loadSettings = this.notificationStatus() === 'ENABLED' && registrationId;
         untracked(() => {
            this.fcmSettings = null;
            if (loadSettings) {
               this.firebaseDataService.getFirebaseRegistration(registrationId).subscribe((settings) => {
                  this.fcmSettings = settings;
               });
            }
         });
      });
   }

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

   public setSunLocation(location: GeoLocation) {
      this.store.dispatch(new SetSunLocation(location));
   }

   public resetSunLocation() {
      this.store.dispatch(new SetSunLocation(DEFAULT_SUN_LOCATION));
   }

   public togglePushNotifications() {
      if (this.notificationEnabled()) {
         this.disablePushNotifications();
      } else {
         this.enablePushNotifications();
      }
   }

   public disablePushNotifications() {
      this.store
         .dispatch(new DisableNotifications())
         .pipe(monitorSignal(this.streamMonitor))
         .subscribe(() => {
            // The unregistered service worker is cached by the Firebase SDK, so re-enabling needs a fresh page.
            if (this.notificationStatus() === 'DISABLED') {
               location.reload();
            }
         });
   }

   public enablePushNotifications() {
      this.store.dispatch(new EnableNotifications()).pipe(monitorSignal(this.streamMonitor)).subscribe();
   }

   public retryPushNotifications() {
      if (!this.streamMonitor().isActive) {
         this.enablePushNotifications();
      }
   }

   public ngOnInit() {
      const buildInfo = this.buildInfoService.getBuildInfo();
      this.buildVersion.set(`${buildInfo.platform}, ${buildInfo.arch}, ${buildInfo.buildDate}`);
      this.lastCommit.set(buildInfo.gitCommit);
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
}
