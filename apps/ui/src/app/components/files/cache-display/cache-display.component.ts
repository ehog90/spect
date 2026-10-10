import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
   selector: 'regor-cache-display',
   template: `
      <div class="cache-display">
         <span class="cache-label">Cache ideje</span>
         <span class="cache-time">{{ time() | date: 'MM-dd HH:mm:ss' }}</span>
      </div>
   `,
   styleUrl: './cache-display.component.scss',
   changeDetection: ChangeDetectionStrategy.OnPush,
   imports: [DatePipe],
})
export class CacheDisplayComponent {
   public readonly time = input<string | Date | null>(null);
}
