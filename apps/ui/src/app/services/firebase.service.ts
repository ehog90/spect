import { inject, Injectable } from '@angular/core';
import { AngularFireAuth } from '@angular/fire/compat/auth';
import { AngularFireDatabase } from '@angular/fire/compat/database';
import { Injector } from '@angular/core';

import { BehaviorSubject, lastValueFrom } from 'rxjs';
import { take } from 'rxjs/operators';

import { environment } from 'environments/environment';
import { getToken, isSupported, Messaging } from '@angular/fire/messaging';

@Injectable({
   providedIn: 'root',
})
export class FirebaseService {
   private injector = inject(Injector);
   private db?: AngularFireDatabase;
   private afAuth?: AngularFireAuth;
   private messaging?: Messaging;

   private get database() {
      return (this.db ??= this.injector.get(AngularFireDatabase));
   }

   private get auth() {
      return (this.afAuth ??= this.injector.get(AngularFireAuth));
   }

   private get messagingInstance() {
      return (this.messaging ??= this.injector.get(Messaging));
   }

   // #region Properties (4)

   private readonly firebaseServiceLocation = '/firebase-messaging-sw.js';

   private _isFirebaseSupported = false;

   public currentMessage = new BehaviorSubject(null);

   // #endregion Properties (4)

   // #region Constructors (1)

   constructor() {
      this.checkFirebaseSupport();
   }

   private async checkFirebaseSupport() {
      const supported = await isSupported();
      this._isFirebaseSupported = supported;
   }

   // #endregion Constructors (1)

   // #region Public Accessors (1)

   public get isFirebaseSupported() {
      return this._isFirebaseSupported;
   }

   // #endregion Public Accessors (1)

   // #region Private Accessors (1)

   private get serviceWorkerAvailable() {
      return 'serviceWorker' in navigator;
   }

   // #endregion Private Accessors (1)

   // #region Public Methods (5)

   public async getFirebasePermissionAndUpdate(): Promise<string | null> {
      await Notification.requestPermission();
      const token = await this.requestPermission();
      await this.updateToken(token);
      return token;
   }

   public async isFirebaseServiceRegistered(): Promise<boolean> {
      if (!this.serviceWorkerAvailable) {
         return Promise.resolve(false);
      }
      const registrations = await navigator.serviceWorker.getRegistrations();
      for (const registration of registrations) {
         if (
            registration?.active?.scriptURL === window.location.origin + this.firebaseServiceLocation &&
            registration.active.state === 'activated'
         ) {
            return Promise.resolve(true);
         }
      }
      return Promise.resolve(false);
   }

   public async requestPermission(retry = 3) {
      for (let attempt = 0; attempt < retry; ++attempt) {
         try {
            const currentToken = await getToken(this.messagingInstance, {
               vapidKey: environment.firebase.vapidKey,
            });
            console.log('Firebase Token', currentToken);
            return currentToken;
         } catch (err) {
            console.log('Cannot obtain Firebase Token', err);
         }
      }
      console.log('Cannot obtain Firebase Token');
      return null;
   }

   public async unRegisterFirebaseService() {
      if (!this.serviceWorkerAvailable) {
         return;
      }
      const registrations = await navigator.serviceWorker.getRegistrations();
      for (const registration of registrations) {
         await registration.unregister();
         if (registration.active?.scriptURL.startsWith(window.location.origin)) {
            await registration.unregister();
         }
      }
   }

   public async updateToken(token) {
      const user = await lastValueFrom(this.auth.authState.pipe(take(1)));
      if (!user) {
         return;
      }
      const data = { [user.uid]: token };
      await this.database.object('fcmTokens/').update(data);
   }

   // #endregion Public Methods (5)
}
