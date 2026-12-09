import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { SparklinePath } from '@app/types/container-metrics.type';

/** Tiny trend line drawn from a precomputed path; scales to its box (set width/height on the host). */
@Component({
   selector: 'regor-container-sparkline',
   template: `
      @let p = path();
      @if (p) {
         <svg viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            <path class="spark-area" [attr.d]="p.area" />
            <path class="spark-line" [attr.d]="p.line" vector-effect="non-scaling-stroke" />
         </svg>
      } @else {
         <span class="spark-empty" aria-hidden="true"></span>
      }
   `,
   styles: `
      :host {
         display: block;
         width: 100%;
         height: 100%;
         color: var(--spark-color, currentColor);
      }

      svg {
         display: block;
         width: 100%;
         height: 100%;
         overflow: visible;
      }

      .spark-line {
         fill: none;
         stroke: currentColor;
         stroke-width: 1.5px;
         stroke-linejoin: round;
         stroke-linecap: round;
      }

      .spark-area {
         fill: currentColor;
         opacity: 0.14;
      }

      .spark-empty {
         display: block;
         height: 100%;
         border-bottom: 1px dashed currentColor;
         opacity: 0.25;
         transform: translateY(-50%);
      }
   `,
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContainerSparklineComponent {
   public readonly path = input<SparklinePath | null>(null);
}
