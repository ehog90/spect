import {Component, OnInit} from '@angular/core';
import {BackendService} from '../services/backend.service';
import {MessagingService} from '../messaging.service';
import {ServiceWorkerService} from '../service-worker.service';
import {PlatformLocation} from '@angular/common';
import {IFirebaseEntity} from '../interfaces';

@Component({
  selector: 'regor-notification-settings',
  templateUrl: './notification-settings.component.html',
  styleUrls: ['./notification-settings.component.scss']
})
export class NotificationSettingsComponent implements OnInit {
  public fcmToken: string;
  public serviceWorkerRegistered = false;
  public fcmSettings: IFirebaseEntity | null;

  constructor(private backendService: BackendService,
              private messagingService: MessagingService,
              public swService: ServiceWorkerService) {
  }

  async ngOnInit() {
    this.serviceWorkerRegistered = await this.swService.isFirebaseServiceRegistered();
    if (this.serviceWorkerRegistered) {
      this.fcmToken = await this.messagingService.getPermissionAndUpdate();
      if (this.fcmToken) {
        this.fcmSettings = await this.backendService.getFirebaseRegistration(this.fcmToken).toPromise();
      }
    }
  }

  public async enablePushNotifications() {
    this.fcmToken = await this.messagingService.getPermissionAndUpdate();
    if (this.fcmToken) {
      await this.backendService.putFirebaseRegistration({
        regId: this.fcmToken,
        props: {
          notifRegoring: true,
          notifPastes: false
        }
      }).subscribe(() => location.reload());
    }
  }

  public async disablePushNotifications() {
    const token = this.fcmToken;
    this.fcmToken = null;
    await this.backendService.deleteFirebaseRegistration(token).toPromise();
    await this.swService.unRegisterFirebaseService();
    location.reload();
  }

  public saveNotificationSettings() {
    this.backendService.putFirebaseRegistration(this.fcmSettings).subscribe(() => alert('Beállítások mentve'),
      () => alert('Hiba a mentéskor!'));
  }

}
