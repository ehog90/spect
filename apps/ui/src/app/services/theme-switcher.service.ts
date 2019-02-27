import { Injectable } from '@angular/core';
import { resource } from 'selenium-webdriver/http';

@Injectable({
  providedIn: 'root'
})
export class ThemeSwitcherService {

  constructor() { }

  public getStylesheetResources(): HTMLLinkElement[] {
    const nodes = document.getElementsByTagName("link");
    const elements: HTMLLinkElement[] = [];
    for (let i = 0; i < nodes.length; ++i) {
      elements.push(nodes[i]);
    }
    return elements.filter(e => e.rel === 'stylesheet' && e.title);
  }

  private containsStyle(name: string) {
    return this.getStylesheetResources()
      .filter(s => s.title === name)
      .length > 0;
  }
  public switchStyle(name: string) {
    if (!this.containsStyle(name)) {
      return;
    }
    this.getStylesheetResources()
      .filter(s => s.title)
      .map(s => s.disabled = s.title !== name);
  }

  public getActiveStyles(): HTMLLinkElement[] {
    return this.getStylesheetResources().filter(s => !s.disabled);
  }
  public getFirstActiveStyle(): string | null {
    const active = this.getActiveStyles();
    return active.length > 0 ? active[0].title : null;
  }
}
