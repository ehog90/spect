import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { ChatHeatmap } from '@app/types/chat.type';
import { BackendService } from '@services/backend.service';
import { of } from 'rxjs';
import { HeatmapComponent } from '../../../heatmap/heatmap/heatmap.component';
import { ChatBlockBase } from '../../shared/chat-block/chat-block-base';
import { ChatBlockComponent } from '../../shared/chat-block/chat-block.component';
import { ChatBlockFullDirective } from '../../shared/chat-block/chat-block-views.directive';

/**
 * One `heatmaps` block of a chat answer, with the regular heatmap component set up as on the cadre sheet: a user's
 * heatmap is loaded by the component from the user's profile, a label's aggregate is loaded here
 * (`GET /api/heatmap/label/{label}` with the viewer's time zone) and handed over, as the cadre sheet's label tab does.
 * Drawn only once scrolled into view.
 */
@Component({
   selector: 'regor-chat-heatmap',
   template: `
      @let b = block();
      <regor-chat-block
         [ctx]="ctx()"
         kind="Hőtérkép"
         icon="fire"
         [userId]="b.userId"
         [subtitle]="b.userId ? '' : (b.label ?? '')"
      >
         <ng-template chatBlockFull>
            <div class="ch-heatmap">
               @defer (on viewport) {
                  @if (b.userId) {
                     <!-- Same inputs as the cadre sheet's user tab: the heatmap loads the user's profile statistics. -->
                     <regor-heatmap [userId]="b.userId" [animations]="false" />
                  } @else if (b.label) {
                     @if (labelActivity.value(); as activity) {
                        <!-- Same inputs as the cadre sheet's label tab. The heatmap needs an id to start; the label
                             stands in, and clicks list the label's comments. -->
                        <regor-heatmap
                           [userId]="b.label"
                           [activity]="activity"
                           [animations]="false"
                           [commentsLabel]="b.label"
                        />
                     } @else if (labelActivity.error()) {
                        <p class="ch-state">
                           <fa-icon [icon]="['fas', 'triangle-exclamation']" />Nem sikerült betölteni a
                           hőtérképet.
                        </p>
                     }
                  }
               } @placeholder {
                  <div class="ch-placeholder" aria-hidden="true"></div>
               }
            </div>
         </ng-template>
      </regor-chat-block>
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

      .ch-placeholder {
         height: 36rem;
         border-radius: 0.8rem;
         background: rgba(var(--bs-primary-rgb), 0.05);

         @media (max-width: 575.98px) {
            height: 43rem;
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
   imports: [FaIconComponent, HeatmapComponent, ChatBlockComponent, ChatBlockFullDirective],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatHeatmapComponent extends ChatBlockBase<ChatHeatmap> {
   private readonly backend = inject(BackendService);

   /** Only requested for label blocks; a user block leaves it idle. */
   public readonly labelActivity = rxResource({
      params: () => {
         const label = this.block().label;
         return this.enabled() && label ? { label, tick: this.ctx().refreshTick() } : undefined;
      },
      stream: ({ params }) => (params ? this.backend.getAggregatedHeatmapForLabel(params.label) : of(null)),
   });
}
