import { PlatformLocation } from '@angular/common';
import { Injectable } from '@angular/core';

@Injectable()
export class ServiceWorkerService {
   // #region Properties (2)

   private static firebaseServiceLocation = '/firebase-messaging-sw.js';

   public scope: string;

   // #endregion Properties (2)

   // #region Constructors (1)

   constructor(private ploc: PlatformLocation) {
      this.scope = (this.ploc as any).location.origin;
   }

   // #endregion Constructors (1)

   // #region Public Accessors (1)

   public get serviceWorkerAvailable() {
      return 'serviceWorker' in navigator;
   }

   // #endregion Public Accessors (1)

   // #region Public Methods (2)

   public async isFirebaseServiceRegistered(): Promise<boolean> {
      if (!this.serviceWorkerAvailable) {
         return Promise.resolve(false);
      }
      const registrations = await navigator.serviceWorker.getRegistrations();
      for (const registration of registrations) {
         if (
            registration?.active?.scriptURL === this.scope + ServiceWorkerService.firebaseServiceLocation &&
            registration.active.state === 'activated'
         ) {
            return Promise.resolve(true);
         }
      }
      return Promise.resolve(false);
   }

   public async unRegisterFirebaseService() {
      if (!this.serviceWorkerAvailable) {
         return;
      }
      const registrations = await navigator.serviceWorker.getRegistrations();
      for (const registration of registrations) {
         await registration.unregister();
         if (registration.active?.scriptURL.startsWith(this.scope)) {
            await registration.unregister();
         }
      }
   }

   // #endregion Public Methods (2)
}
