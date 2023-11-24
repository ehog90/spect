import { Injectable } from '@angular/core';
import { LocalStorage } from 'ngx-webstorage';
import { Subject } from 'rxjs';

import { ITheme } from './../interfaces';

@Injectable({
   providedIn: 'root',
})
export class ThemeService {
   // #region Properties (3)

   @LocalStorage()
   private theme: string | null;

   public readonly allThemes: ITheme[] = [
      {
         chartMain: '#ffc107',
         chartLegendBg: 'transparent',
         chartLegendFg: '#ffc107',
         foregroundColor: '#ffc107',
         backgroundColor: '#3c4248',
         name: 'dark-style',
      },
      {
         chartMain: '#cc4b00',
         chartLegendBg: '#cc4b00',
         chartLegendFg: '#fafafa',
         foregroundColor: '#cc4b00',
         backgroundColor: '#fafafa',
         name: 'light-style',
      },
   ];

   public themeChanged = new Subject<string>();

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor() {
      this.switchToSaved();
   }

   // #endregion Constructors (1)

   // #region Public Accessors (5)

   public get activeStyles(): HTMLLinkElement[] {
      return this.stylesheetResources.filter((s) => !s.disabled);
   }

   public get colors() {
      const theme = this.firstActiveStyle;
      return this.allThemes.filter((t) => t.name === theme.name)?.[0];
   }

   public get firstActiveStyle(): ITheme {
      const themeName = this.activeStyles.length > 0 ? this.activeStyles[0].title : 'dark-style';
      return this.allThemes.filter((t) => t.name === themeName)?.[0];
   }

   public get stylesheetResources(): HTMLLinkElement[] {
      const elements = Array.from(document.getElementsByTagName('link'));
      return elements.filter((e) => e.rel.indexOf('stylesheet') !== -1 && e.title);
   }

   public get unselectedThemes() {
      const theme = this.firstActiveStyle;
      return this.allThemes.filter((t) => t.name !== theme.name);
   }

   // #endregion Public Accessors (5)

   // #region Public Methods (2)

   public switchStyle(name: string) {
      if (!this.containsStyle(name)) {
         return;
      }
      this.stylesheetResources.filter((s) => s.title).map((s) => (s.disabled = s.title !== name));
      this.themeChanged.next(name);
      this.theme = name;
   }

   public switchToSaved() {
      const theme = this.theme ?? 'dark-style';
      this.switchStyle(theme);
   }

   // #endregion Public Methods (2)

   // #region Private Methods (1)

   private containsStyle(name: string) {
      return this.stylesheetResources.filter((s) => s.title === name).length > 0;
   }

   // #endregion Private Methods (1)
}
