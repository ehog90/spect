import { Component, OnInit } from "@angular/core";
import { IFirebaseEntity } from "@app/interfaces";
import { createMonitor, monitor } from "@rx/stream-monitor";
import { BackendService } from "@services/backend.service";
import { LocalPersistenceService } from "@services/local-persistence.service";
import { MessagingService } from "@services/messaging.service";
import { ServiceWorkerService } from "@services/service-worker.service";
import { TimezoneService } from "@services/timezone.service";
import { ToastrService } from "ngx-toastr";
import { from, of } from "rxjs";
import { flatMap } from "rxjs/operators";

@Component({
  selector: "regor-settings",
  templateUrl: "./settings.component.html",
  styleUrls: ["./settings.component.scss"]
})
export class SettingsComponent implements OnInit {
  public fcmToken: string;
  public serviceWorkerRegistered = false;
  public fcmSettings: IFirebaseEntity | null;
  public streamMonitor = createMonitor();

  public get ianaTimeZoneId(): string {
    return this.timezoneService.resolveCurrentTimezone();
  }

  constructor(
    private backendService: BackendService,
    private messagingService: MessagingService,
    public swService: ServiceWorkerService,
    public localPersistenceService: LocalPersistenceService,
    private timezoneService: TimezoneService,
    private toastr: ToastrService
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

  public clearLastCheckedUsers() {
    this.localPersistenceService.clearLastCheckedUsers();
    this.toastr.info(
      "A legutoljára megtekintett felhasználók adatai törölve.",
      "Lokálisan tárolt adatok"
    );
  }

  public clearKeywords() {
    this.localPersistenceService.clearKeywords();
    this.toastr.info(
      "A komment-keresési kulcsszavak törölve.",
      "Lokálisan tárolt adatok"
    );
  }
}
