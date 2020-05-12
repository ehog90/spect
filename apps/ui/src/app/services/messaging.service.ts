import '@firebase/messaging';

import { Injectable } from '@angular/core';
import { AngularFireAuth } from '@angular/fire/auth';
import { AngularFireDatabase } from '@angular/fire/database';
import { firebase } from '@firebase/app';
import { BehaviorSubject } from 'rxjs';
import { take } from 'rxjs/operators';

@Injectable()
export class MessagingService {
   // #region Properties (2)

   public currentMessage = new BehaviorSubject(null);
   public messaging: firebase.messaging.Messaging | null;

   // #endregion Properties (2)

   // #region Constructors (1)

   constructor(private db: AngularFireDatabase, private afAuth: AngularFireAuth) {
      try {
         this.messaging = firebase.messaging();
      } catch (e) {
         this.messaging = null;
      }
   }

   // #endregion Constructors (1)

   // #region Public Methods (3)

   public async getPermission() {
      await Notification.requestPermission();
      return this.messaging?.getToken();
   }

   public async getPermissionAndUpdate(): Promise<string | null> {
      for (let i = 0; i < 5; ++i) {
         try {
            const token = await this.getPermission();
            await this.updateToken(token);
            console.log('FCM token: ', token);
            return Promise.resolve(token ?? null);
         } catch (exc) {
            console.error('FCM error');
            console.error(exc);
         }
      }
      return Promise.resolve(null);
   }

   public async updateToken(token) {
      const user = await this.afAuth.authState.pipe(take(1)).toPromise();
      if (!user) {
         return;
      }
      const data = { [user.uid]: token };
      console.log('data is');
      console.log(data);
      await this.db.object('fcmTokens/').update(data);
   }

   // #endregion Public Methods (3)
}
