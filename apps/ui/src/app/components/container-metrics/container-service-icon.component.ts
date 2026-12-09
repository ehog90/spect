import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { IconName } from '@fortawesome/fontawesome-svg-core';
import type { ContainerBrandGlyph } from '@app/types/container-metrics.type';

/** The brand glyph of a service when it has one (drawn in the current text colour), its FontAwesome icon otherwise. */
@Component({
   selector: 'regor-container-service-icon',
   template: `
      @let glyph = brand();
      @if (glyph) {
         <svg viewBox="0 0 24 24" role="img" [attr.aria-label]="glyph.title" focusable="false">
            <path [attr.d]="glyph.path" />
         </svg>
      } @else {
         <fa-icon [icon]="['fas', icon()]" />
      }
   `,
   styles: `
      :host {
         display: inline-flex;
         align-items: center;
         justify-content: center;
         line-height: 1;
      }

      svg {
         width: 1.15em;
         height: 1.15em;
         fill: currentColor;
      }
   `,
   imports: [FaIconComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContainerServiceIconComponent {
   public readonly icon = input.required<IconName>();
   public readonly brand = input<ContainerBrandGlyph | null>(null);
}
