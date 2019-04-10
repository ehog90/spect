import { Injectable } from "@angular/core";
import { maybe } from "@app/maybe/maybe";
import { LocalStorage } from "ngx-webstorage";
import { Subject } from "rxjs";

@Injectable({
  providedIn: "root"
})
export class ThemeService {
  constructor() {
    this.switchToSaved();
  }

  public get colors() {
    const color = maybe(this.getFirstActiveStyle()).orElse("dark-style");
    return ThemeService.colorMap[color];
  }

  private static colorMap = {
    "dark-style": {
      chartMain: "#ffc107",
      chartLegendBg: "transparent",
      chartLegendFg: "#ffc107",
      primary: "#ffc107",
      bg: "#3c4248"
    },
    "light-style": {
      chartMain: "#cc4b00",
      chartLegendBg: "#cc4b00",
      chartLegendFg: "#fafafa",
      primary: "#cc4b00",
      bg: "#fafafa"
    },
    "light-green-style": {
      chartMain: "#3e5800",
      chartLegendBg: "#3e5800",
      chartLegendFg: "#eeeeee",
      primary: "#3e5800",
      bg: "#eeeeee"
    },
    "444ish-style": {
      chartMain: "#ffff73",
      chartLegendBg: "transparent",
      chartLegendFg: "#ffff73",
      primary: "#ffff73",
      bg: "#222222"
    }
  };

  @LocalStorage()
  private theme: string | null;
  public themeChanged = new Subject<string>();

  public getStylesheetResources(): HTMLLinkElement[] {
    const nodes = document.getElementsByTagName("link");
    const elements: HTMLLinkElement[] = [];
    for (let i = 0; i < nodes.length; ++i) {
      elements.push(nodes[i]);
    }
    return elements.filter((e) => e.rel === "stylesheet" && e.title);
  }

  private containsStyle(name: string) {
    return (
      this.getStylesheetResources().filter((s) => s.title === name).length > 0
    );
  }

  public switchToSaved() {
    const theme = maybe(this.theme).orElse("dark-style");
    this.switchStyle(theme);
  }

  public switchStyle(name: string) {
    if (!this.containsStyle(name)) {
      return;
    }
    this.getStylesheetResources()
      .filter((s) => s.title)
      .map((s) => (s.disabled = s.title !== name));
    this.themeChanged.next(name);
    this.theme = name;
  }

  public getActiveStyles(): HTMLLinkElement[] {
    return this.getStylesheetResources().filter((s) => !s.disabled);
  }
  public getFirstActiveStyle(): string | null {
    const active = this.getActiveStyles();
    return active.length > 0 ? active[0].title : null;
  }
}
