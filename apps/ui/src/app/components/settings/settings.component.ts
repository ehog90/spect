import { Component, OnInit } from '@angular/core';

import { toSignal } from '@angular/core/rxjs-interop';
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
import { SpeechState } from '../../store/speech/speech.state';
import {
   SetPitch,
   SetRate,
   ToggleSpellCommentTime,
   ToggleSpellAuthor,
} from '../../store/speech/speech.actions';
import { GenericState } from '../../store/generic/generic.state';
import { ToggleDerefererForDisqus, ToggleDerefererForExternal } from '../../store/generic/generic.actions';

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
   public testSpeechValue = 'Dolgozni, termelni, szolgáltatni!';
   public streamMonitor = createMonitor();

   @Select(UserState.getUsers)
   public lastCheckedUsers$: Observable<IUserNameWithId[]>;

   @Select(SpeechState.getPitch)
   public pitch$: Observable<number>;

   @Select(SpeechState.getRate)
   public rate$: Observable<number>;

   @Select(SpeechState.getSpellAuthor)
   private spellAuthor$!: Observable<boolean>;

   @Select(SpeechState.getSpellCommentTime)
   private spellCommentTime$!: Observable<boolean>;

   @Select(GenericState.getDisqusDereferer)
   private disqusDereferer$!: Observable<boolean>;

   @Select(GenericState.getExternalDereferer)
   private externalDereferer$!: Observable<boolean>;

   public spellAuthor = toSignal(this.spellAuthor$);
   public spellCommentTime = toSignal(this.spellCommentTime$);
   public disqusDereferer = toSignal(this.disqusDereferer$);
   public externalDereferer = toSignal(this.externalDereferer$);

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

   public togglePushNotifications() {
      if (this.serviceWorkerRegistered) {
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
