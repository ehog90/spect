import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { ContainerSeverity, ServiceView } from '@app/types/container-metrics.type';
import {
   cpuSeverity,
   formatAge,
   formatBytes,
   formatPercent,
   formatRate,
   memorySeverity,
} from '@helpers/container-metrics.helper';
import { ContainerServiceIconComponent } from './container-service-icon.component';
import { ContainerSparklineComponent } from './container-sparkline.component';

/** One Compose service: totals over its reporting replicas, then one compact row per replica. */
@Component({
   selector: 'regor-container-service-card',
   templateUrl: './container-service-card.component.html',
   styleUrls: ['./container-service-card.component.scss'],
   imports: [FaIconComponent, ContainerSparklineComponent, ContainerServiceIconComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
   host: {
      '[style.--entity]': 'service().color',
      '[class.sev-warn]': "service().severity === 'warn'",
      '[class.sev-crit]': "service().severity === 'crit'",
   },
})
export class ContainerServiceCardComponent {
   public readonly service = input.required<ServiceView>();
   /** Clock for the sample ages; ticks in the parent. */
   public readonly now = input.required<number>();

   public readonly bytes = formatBytes;
   public readonly rate = formatRate;
   public readonly percent = formatPercent;
   public readonly age = formatAge;

   public cpuLevel(value: number): ContainerSeverity {
      return cpuSeverity(value);
   }

   public memoryLevel(value: number): ContainerSeverity {
      return memorySeverity(value);
   }

   public bar(value: number): number {
      return Math.min(100, Math.max(0, value));
   }
}
