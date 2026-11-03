import { Component, OnInit, input, ChangeDetectionStrategy } from '@angular/core';

@Component({
   selector: 'regor-theme-selector',
   template: `
      <div class="selector-host">
         <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
            <path fill="#818181" d="M74.35 7.83h-48.7L1.31 50l24.34 42.17h48.7L98.69 50z" />
            <path [attr.fill]="foregroundColor()" d="M30.96 17.02L11.92 50l19.04 32.98 38.08-65.96z" />
            <path [attr.fill]="backgroundColor()" d="M88.08 50L69.04 17.02 30.96 82.98h38.08z" />
         </svg>
      </div>
   `,
   styleUrls: ['./theme-selector.component.scss'],
   changeDetection: ChangeDetectionStrategy.Eager,
   standalone: true,
})
export class ThemeSelectorComponent implements OnInit {
   // #region Properties (3)

   public readonly backgroundColor = input('red');
   public readonly foregroundColor = input('white');
   public readonly name = input<string>(undefined);

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit() {}

   // #endregion Public Methods (1)
}
