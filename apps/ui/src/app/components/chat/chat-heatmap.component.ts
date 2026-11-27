import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { ChatHeatmap } from '@app/types/chat.type';
import { BackendService } from '@services/backend.service';
import { of } from 'rxjs';
import { HeatmapComponent } from '../heatmap/heatmap/heatmap.component';

/**
 * One `heatmaps` block of a chat answer, with the regular heatmap component set up as on the cadre sheet: a user's
 * heatmap is loaded by the component from the user's profile, a label's aggregate is loaded here
 * (`GET /api/heatmap/label/{label}` with the viewer's time zone) and handed over, as the cadre sheet's label tab does.
 */
@Component({
   selector: 'regor-chat-heatmap',
   template: `
      @let block = heatmap();
      <div class="ch-heatmap">
         @if (block.userId) {
            <!-- Same inputs as the cadre sheet's user tab: the heatmap loads the user's profile statistics itself. -->
            <regor-heatmap [userId]="block.userId" [animations]="false" />
         } @else if (block.label) {
            @if (labelActivity.value(); as activity) {
               <!-- Same inputs as the cadre sheet's label tab. The heatmap needs an id to start; the label stands in,
                    and clicks list the label's comments. -->
               <regor-heatmap
                  [userId]="block.label"
                  [activity]="activity"
                  [animations]="false"
                  [commentsLabel]="block.label"
               />
            } @else if (labelActivity.error()) {
               <p class="ch-state">
                  <fa-icon [icon]="['fas', 'triangle-exclamation']" />Nem sikerült betölteni a hőtérképet.
               </p>
            }
         }
      </div>
   `,
   styles: `
      :host {
         display: block;
         min-width: 0;
      }

      // The cadre sheet's heatmap height, reserved up front so the answer does not jump when the data arrives.
      .ch-heatmap {
         min-height: 36rem;

         @media (max-width: 575.98px) {
            min-height: 43rem;
         }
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
