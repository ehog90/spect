import { AfterContentInit, Component, OnInit } from "@angular/core";
import { Router } from "@angular/router";
import { filter } from "rxjs/operators";

import { BackendService } from "./services/backend.service";
import { MessagingService } from "./services/messaging.service";
import { ServiceWorkerService } from "./services/service-worker.service";
import { ThemeService } from "./services/theme.service";

type FirebaseStatus = "UNKNOWN" | "ERROR" | "EXPIRED" | "OK";
declare const $: any;

@Component({
  selector: "regor-root",
  templateUrl: "./app.component.html",
  styleUrls: ["./app.component.scss"]
})
export class AppComponent implements OnInit {
  public firebaseStatus: FirebaseStatus = "UNKNOWN";
  public searchString = "";
  public themes = [
    {
      foregroundColor: "#ffc107",
      backgroundColor: "#3c4248",
      name: "dark-style"
    },
    {
      foregroundColor: "#cc4b00",
      backgroundColor: "#fafafa",
      name: "light-style"
    },
    {
      foregroundColor: "#3e5800",
      backgroundColor: "#eeeeee",
      name: "light-green-style"
    },
    {
      foregroundColor: "#222222",
      backgroundColor: "#ffff73",
      name: "444ish-style"
    }
  ];

  public get otherThemes() {
    return this.themes.filter(
      (x) => x.name !== this.themeSwitcher.getFirstActiveStyle()
    );
  }

  constructor(
    private messagingService: MessagingService,
    private swService: ServiceWorkerService,
    public themeSwitcher: ThemeService,
    private router: Router,
    private backendService: BackendService
  ) {}

  // TODO: Refactor
  public toggleSidebar() {
    $("#sidebar").addClass("active");
    $(".overlay").addClass("active");
    $(".collapse.in").toggleClass("in");
    $("a[aria-expanded=true]").attr("aria-expanded", "false");
    $("#logo").addClass("d-none");
  }

  public async ngOnInit() {
    console.table(this.themeSwitcher.getStylesheetResources());
    const _this = this;
    // TODO: Refactor
    $("#dismiss, .overlay, ul.components>li>a").on("click", function() {
      $("#sidebar").removeClass("active");
      $(".overlay").removeClass("active");
      $("#logo").removeClass("d-none");
      _this.searchString = "";
    });
    try {
      const isRegistered = await this.swService.isFirebaseServiceRegistered();
      if (isRegistered) {
        const token = await this.messagingService.getPermissionAndUpdate();
        if (!token) {
          this.firebaseStatus = "ERROR";
          return;
        }
        this.backendService.touchFirebaseRegistration(token).subscribe(
          (result) => (this.firebaseStatus = "OK"),
          (error) => {
            if (error.status === 404) {
              this.firebaseStatus = "EXPIRED";
            } else {
              this.firebaseStatus = "ERROR";
            }
          }
        );
      }
    } catch (e) {
      this.firebaseStatus = "ERROR";
    }
  }

  public openStartPage() {
    this.router.navigate(["latest", "all"]);
  }
  public switchTheme() {
    if (this.themeSwitcher.getFirstActiveStyle() === "dark-style") {
      this.themeSwitcher.switchStyle("light-style");
    } else {
      this.themeSwitcher.switchStyle("dark-style");
    }
  }
}
