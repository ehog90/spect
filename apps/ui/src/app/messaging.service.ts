import {Injectable} from '@angular/core';
import {AngularFireDatabase} from 'angularfire2/database';
import {AngularFireAuth} from 'angularfire2/auth';
import * as firebase from 'firebase';
import 'rxjs/add/operator/take';
import {BehaviorSubject} from 'rxjs/BehaviorSubject';

@Injectable()
export class MessagingService {
  messaging = firebase.messaging();
  currentMessage = new BehaviorSubject(null);

  constructor(private db: AngularFireDatabase, private afAuth: AngularFireAuth) {
  }

  public updateToken(token) {
    this.afAuth.authState.take(1).subscribe(user => {
      if (!user) {
        return;
      }
      const data = {[user.uid]: token};
      console.log('data is');
      console.log(data);
      this.db.object('fcmTokens/').update(data);
    });
  }

  public async getPermission() {
    await this.messaging.requestPermission();
    return this.messaging.getToken();
  }
  public async getPermissionAndUpdate(): Promise<string> {
    for (let i = 0; i < 5; ++i) {
      try {
        const token = await this.getPermission();
        this.updateToken(token);
        console.log('FCM token: ', token);
        return Promise.resolve(token);
      } catch (exc) {
        console.log('FCM error');
      }
    }
    return Promise.reject('Failed to obtain the FCM token!');
  }
}
