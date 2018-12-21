import "@firebase/messaging";

import { Injectable } from "@angular/core";
import { AngularFireAuth } from "@angular/fire/auth";
import { AngularFireDatabase } from "@angular/fire/database";
import { firebase } from "@firebase/app";
import { BehaviorSubject } from "rxjs";
import { take } from "rxjs/operators";

@Injectable()
export class MessagingService {
  public messaging: firebase.messaging.Messaging | null;
  public currentMessage = new BehaviorSubject(null);

  constructor(
    private db: AngularFireDatabase,
    private afAuth: AngularFireAuth
  ) {
    try {
      this.messaging = firebase.messaging();
    } catch (e) {
      this.messaging = null;
    }
  }

  public async updateToken(token) {
    const user = await this.afAuth.authState.pipe(take(1)).toPromise();
    if (!user) {
      return;
    }
    const data = { [user.uid]: token };
    console.log("data is");
    console.log(data);
    await this.db.object("fcmTokens/").update(data);
  }

  public async getPermission() {
    await this.messaging.requestPermission();
    return this.messaging.getToken();
  }

  public async getPermissionAndUpdate(): Promise<string | null> {
    for (let i = 0; i < 5; ++i) {
      try {
        const token = await this.getPermission();
        await this.updateToken(token);
        console.log("FCM token: ", token);
        return Promise.resolve(token);
      } catch (exc) {
        console.error("FCM error");
        console.error(exc);
      }
    }
    return Promise.resolve(null);
  }
}
