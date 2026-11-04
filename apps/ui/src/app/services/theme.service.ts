import { Injectable, inject } from '@angular/core';
import { Subject } from 'rxjs';

import { Theme } from '@app/types/theme.type';
import { Store } from '@ngxs/store';
import { GenericState } from '@app/store/generic/generic.state';
import { SetTheme } from '@app/store/generic/generic.actions';

type ThemeName = 'dark-style' | 'light-style';

@Injectable({
   providedIn: 'root',
})
export class ThemeService {
   private readonly store = inject(Store);

   // #region Properties (3)

   private theme = this.store.selectSignal(GenericState.getTheme);

   /**
    * Preview metadata for the theme selector. Live colours (charts etc.) are
    * read from the CSS custom properties set in styling/_palette.scss via the
    * `colors` getter, so this is only the small static set the selector needs.
    */
   public readonly allThemes: Theme[] = [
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

   // #region Public Accessors (3)

   /**
    * Live theme colours, read from CSS custom properties on <html>. Single
    * source of truth shared with the stylesheet (no more duplicated palette).
    */
   public get colors(): Theme {
      const cs = getComputedStyle(document.documentElement);
      const read = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
      return {
         chartMain: read('--chart-main', '#ffc107'),
         chartLegendBg: read('--chart-legend-bg', 'transparent'),
         chartLegendFg: read('--chart-legend-fg', '#ffc107'),
         foregroundColor: read('--chart-foreground', '#ffc107'),
         backgroundColor: read('--chart-background', '#3c4248'),
         name: this.activeName,
      };
   }

   public get firstActiveStyle(): Theme {
      return this.allThemes.find((t) => t.name === this.activeName) ?? this.allThemes[0];
   }

   public get unselectedThemes() {
      return this.allThemes.filter((t) => t.name !== this.activeName);
   }

   // #endregion Public Accessors (3)

   // #region Public Methods (2)

   public switchStyle(name: ThemeName) {
      const el = document.documentElement;
      el.classList.remove('dark', 'light');
      el.classList.add(name === 'light-style' ? 'light' : 'dark');
      this.themeChanged.next(name);
      this.store.dispatch(new SetTheme(name));
   }

   public switchToSaved() {
      this.switchStyle(this.theme());
   }

   // #endregion Public Methods (2)

   // #region Private Accessors (1)

   private get activeName(): ThemeName {
      return document.documentElement.classList.contains('light') ? 'light-style' : 'dark-style';
   }

   // #endregion Private Accessors (1)
}
