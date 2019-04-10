import { Component, OnInit } from '@angular/core';
import { LocalPersistenceService } from '@services/local-persistence.service';
import { TimezoneService } from '@services/timezone.service';
import { ToastrService } from 'ngx-toastr';

@Component({
  selector: "regor-settings",
  templateUrl: "./settings.component.html",
  styleUrls: ["./settings.component.scss"]
})
export class SettingsComponent implements OnInit {
  public get ianaTimeZoneId(): string {
    return this.timezoneService.resolveCurrentTimezone();
  }

  constructor(
    public localPersistenceService: LocalPersistenceService,
    private timezoneService: TimezoneService,
    private toastr: ToastrService
  ) {}

  public ngOnInit() {}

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
