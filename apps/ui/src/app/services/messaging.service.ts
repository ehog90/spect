import {Injectable} from '@angular/core';
import {firebase} from '@firebase/app';
import '@firebase/messaging';
import {AngularFireAuth} from 'angularfire2/auth';
import {AngularFireDatabase} from 'angularfire2/database';
import {BehaviorSubject} from 'rxjs';
import {take} from 'rxjs/operators';

@Injectable()
export class MessagingService {
  public messaging: firebase.messaging.Messaging | null;
  public currentMessage = new BehaviorSubject(null);

  constructor(private db: AngularFireDatabase, private afAuth: AngularFireAuth) {
    try {
      this.messaging = firebase.messaging();
    } catch (e) {
      this.messaging = null;
    }
  }

  public updateToken(token) {
    this.afAuth.authState.pipe(take(1)).subscribe(user => {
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
        console.error('FCM error');
        console.error(exc);
      }
    }
    return Promise.reject('Failed to obtain the FCM token!');
  }
}
