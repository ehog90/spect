import { Component, OnInit } from '@angular/core';
import { IFirebaseEntity } from '@app/interfaces';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { BackendService } from '@services/backend.service';
import { MessagingService } from '@services/messaging.service';
import { ServiceWorkerService } from '@services/service-worker.service';
import { from, of } from 'rxjs';
import { flatMap } from 'rxjs/operators';


@Component({
  selector: "regor-notification-settings",
  templateUrl: "./notification-settings.component.html",
  styleUrls: ["./notification-settings.component.scss"]
})
export class NotificationSettingsComponent implements OnInit {
  public fcmToken: string;
  public serviceWorkerRegistered = false;
  public fcmSettings: IFirebaseEntity | null;
  public streamMonitor = createMonitor();

  constructor(
    private backendService: BackendService,
    private messagingService: MessagingService,
    public swService: ServiceWorkerService
  ) {}

  public async ngOnInit() {
    this.serviceWorkerRegistered = await this.swService.isFirebaseServiceRegistered();
    if (this.serviceWorkerRegistered) {
      this.fcmToken = await this.messagingService.getPermissionAndUpdate();
      if (this.fcmToken) {
        this.fcmSettings = await this.backendService
          .getFirebaseRegistration(this.fcmToken)
          .toPromise();
      }
    }
  }

  private async checkRegistrationStatus() {
    this.serviceWorkerRegistered = await this.swService.isFirebaseServiceRegistered();
    if (this.serviceWorkerRegistered) {
      this.fcmSettings = await this.backendService
        .getFirebaseRegistration(this.fcmToken)
        .toPromise();
    } else {
      this.fcmSettings = null;
    }
  }

  public async enablePushNotifications() {
    const getFcm = from(this.messagingService.getPermissionAndUpdate());

    getFcm
      .pipe(
        flatMap((fcmToken) => {
          this.fcmToken = fcmToken;
          return fcmToken
            ? this.backendService.putFirebaseRegistration({
                regId: fcmToken,
                props: {
                  notifRegoring: true,
                  notifPastes: false
                }
              })
            : of(null);
        }),
        flatMap((result) => from(this.checkRegistrationStatus())),
        monitor(this.streamMonitor)
      )
      .subscribe();
  }

  public async disablePushNotifications() {
    const token = this.fcmToken;
    this.fcmToken = null;
    await this.backendService.deleteFirebaseRegistration(token).toPromise();
    await this.swService.unRegisterFirebaseService();
    await this.checkRegistrationStatus();
    location.reload();
  }

  public saveNotificationSettings() {
    this.backendService
      .putFirebaseRegistration(this.fcmSettings)
      .subscribe(
        () => alert("Beállítások mentve"),
        () => alert("Hiba a mentéskor!")
      );
  }
}
