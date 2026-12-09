import { Component, computed, input } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { IconProp } from '@fortawesome/fontawesome-svg-core';

export type UiAlertVariant = 'danger' | 'warning' | 'info';

const variantIcons: Record<UiAlertVariant, IconProp> = {
   danger: ['fas', 'circle-exclamation'],
   warning: ['fas', 'triangle-exclamation'],
   info: ['fas', 'circle-info'],
};

@Component({
   selector: 'regor-ui-alert',
   template: `
      <div
         class="ua"
         [class.ua-danger]="variant() === 'danger'"
         [class.ua-warning]="variant() === 'warning'"
         [attr.role]="variant() === 'danger' ? 'alert' : 'status'"
      >
         <span class="ua-icon" aria-hidden="true"><fa-icon [icon]="resolvedIcon()" /></span>
         <div class="ua-body">
            @if (heading(); as title) {
               <div class="ua-title">{{ title }}</div>
            }
            <div class="ua-text"><ng-content /></div>
            <div class="ua-actions"><ng-content select="[uiAlertActions]" /></div>
         </div>
      </div>
   `,
   styleUrls: ['./ui-alert.component.scss'],
   imports: [FaIconComponent],
})
export class UiAlertComponent {
   // #region Properties (4)

   public readonly heading = input<string>();
   public readonly icon = input<IconProp>();
   public readonly variant = input<UiAlertVariant>('info');

   protected readonly resolvedIcon = computed(() => this.icon() ?? variantIcons[this.variant()]);

   // #endregion Properties (4)
}
