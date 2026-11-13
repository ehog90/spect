import { Injectable } from '@angular/core';
import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getDatabase, ref, update } from 'firebase/database';
import { getMessaging, isSupported, onRegistered, register } from 'firebase/messaging';

import { BehaviorSubject } from 'rxjs';

import { environment } from 'environments/environment';
import { NotificationFailure, nonRetryableFirebaseErrorCodes } from '@app/helpers/notification-error.helper';

@Injectable({
   providedIn: 'root',
})
export class FirebaseService {
   private app?: FirebaseApp;

   private get firebaseApp() {
      return (this.app ??= getApps().length ? getApp() : initializeApp(environment.firebase));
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
      this._isFirebaseSupported = await isSupported();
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

   // #region Private Methods (1)

   private async isNotificationSupported(): Promise<boolean> {
      return typeof Notification !== 'undefined' && this.serviceWorkerAvailable && (await isSupported());
   }

   // #endregion Private Methods (1)

   // #region Public Methods (5)

   public async getFirebasePermissionAndUpdate(): Promise<string> {
      if (!(await this.isNotificationSupported())) {
         throw new NotificationFailure('UNSUPPORTED_BROWSER');
      }
      const permission = await Notification.requestPermission();
      if (permission === 'denied') {
         throw new NotificationFailure('PERMISSION_BLOCKED');
      }
      if (permission !== 'granted') {
         throw new NotificationFailure('PERMISSION_DISMISSED');
      }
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

   public async requestPermission(retry = 3): Promise<string> {
      let lastError: unknown;
      for (let attempt = 0; attempt < retry; ++attempt) {
         try {
            const fid = await this.registerForMessaging();
            console.log('Firebase Installation ID', fid);
            return fid;
         } catch (err) {
            lastError = err;
            console.error('Cannot register for Firebase Messaging', err);
            const code = (err as { code?: unknown } | null)?.code;
            if (typeof code === 'string' && nonRetryableFirebaseErrorCodes.includes(code)) {
               break;
            }
         }
      }
      throw lastError ?? new NotificationFailure('UNKNOWN');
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
      const auth = getAuth(this.firebaseApp);
      await auth.authStateReady();
      const user = auth.currentUser;
      if (!user) {
         return;
      }
      await update(ref(getDatabase(this.firebaseApp), 'fcmTokens/'), { [user.uid]: token });
   }

   // #endregion Public Methods (5)

   // register() reports the Firebase Installation ID through the onRegistered callback rather than returning it
   private registerForMessaging(): Promise<string> {
      const messaging = getMessaging(this.firebaseApp);
      return new Promise<string>((resolve, reject) => {
         const unsubscribe = onRegistered(messaging, (fid) => {
            unsubscribe();
            resolve(fid);
         });
         register(messaging, { vapidKey: environment.firebase.vapidKey }).catch((err) => {
            unsubscribe();
            reject(err);
         });
      });
   }
}
