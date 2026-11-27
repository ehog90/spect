import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { ChatHeatmap } from '@app/types/chat.type';
import { BackendService } from '@services/backend.service';
import { of } from 'rxjs';
import { HeatmapComponent } from '../heatmap/heatmap/heatmap.component';

/**
 * One `heatmaps` block of a chat answer, drawn with the regular heatmap component. A user's heatmap is loaded by the
 * component itself; a label's aggregate is loaded here and handed over, as the cadre sheet's label tab does.
 */
@Component({
   selector: 'regor-chat-heatmap',
   template: `
      @let block = heatmap();
      @if (block.userId) {
         <regor-heatmap [userId]="block.userId" [fromUserProfile]="false" [animations]="false" />
      } @else if (block.label) {
         @if (labelActivity.value(); as activity) {
            <!-- The heatmap needs an id to start; the label stands in, and clicks list the label's comments. -->
            <regor-heatmap
               [userId]="block.label"
               [activity]="activity"
               [commentsLabel]="block.label"
               [animations]="false"
            />
         } @else if (labelActivity.error()) {
            <p class="ch-state">
               <fa-icon [icon]="['fas', 'triangle-exclamation']" />Nem sikerült betölteni a hőtérképet.
            </p>
         } @else {
            <div class="ch-loading" aria-hidden="true"></div>
         }
      }
   `,
   styles: `
      :host {
         display: block;
         min-width: 0;
      }

      .ch-state {
         display: flex;
         align-items: center;
         gap: 0.5rem;
         margin: 0;
         padding: 1rem;
         font-size: 0.82rem;
         font-weight: 600;
         opacity: 0.7;
      }

      .ch-loading {
         height: 12rem;
         border-radius: 0.8rem;
         background: rgba(var(--bs-primary-rgb), 0.06);
      }
   `,
   imports: [FaIconComponent, HeatmapComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatHeatmapComponent {
   private readonly backend = inject(BackendService);

   public readonly heatmap = input.required<ChatHeatmap>();

   /** Only requested for label blocks; a user block leaves it idle. */
   public readonly labelActivity = rxResource({
      params: () => this.heatmap().label ?? undefined,
      stream: ({ params: label }) => (label ? this.backend.getAggregatedHeatmapForLabel(label) : of(null)),
   });
}
