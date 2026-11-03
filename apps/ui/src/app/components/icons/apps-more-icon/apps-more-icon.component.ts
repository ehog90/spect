import { Component, ChangeDetectionStrategy } from '@angular/core';

@Component({
   selector: 'regor-apps-more-icon',
   template: `<svg viewBox="0 0 24 24">
      <rect
         x="3"
         y="3"
         width="9"
         height="9"
         rx="1"
         stroke-width="2"
         stroke-linecap="round"
         stroke-linejoin="round"
      />
      <rect
         x="16"
         y="16"
         width="5"
         height="5"
         rx="0.5"
         stroke-width="2"
         stroke-linecap="round"
         stroke-linejoin="round"
      />
      <rect
         x="16"
         y="7"
         width="5"
         height="5"
         rx="0.5"
         stroke-width="2"
         stroke-linecap="round"
         stroke-linejoin="round"
      />
      <rect
         x="7"
         y="16"
         width="5"
         height="5"
         rx="0.5"
         stroke-width="2"
         stroke-linecap="round"
         stroke-linejoin="round"
      />
   </svg>`,
   changeDetection: ChangeDetectionStrategy.Eager,
   standalone: true,
})
export class AppsMoreIconComponent {}
