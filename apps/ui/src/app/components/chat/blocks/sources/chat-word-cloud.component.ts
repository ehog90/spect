import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { ChatSlidingWordCloud, ChatWordCloud } from '@app/types/chat.type';
import { CadreWordCloudComponent } from '../../../cadre-sheets/word-cloud/cadre-word-cloud.component';
import { SlidingWordCloudComponent } from '../../../cadre-sheets/word-cloud/sliding-word-cloud.component';
import { ChatBlockBase } from '../../shared/chat-block/chat-block-base';
import { ChatBlockComponent } from '../../shared/chat-block/chat-block.component';
import { ChatBlockFullDirective } from '../../shared/chat-block/chat-block-views.directive';

/**
 * A `wordClouds` or `slidingWordClouds` block (`sliding`): the cadre sheet's word cloud of a user, or the one that
 * slides through time, drawn once scrolled into view. The drawing's height follows the block's width.
 */
@Component({
   selector: 'regor-chat-word-cloud',
   template: `
      @let b = block();
      <regor-chat-block
         [ctx]="ctx()"
         kind="Szófelhő"
         icon="cloud"
         [userId]="b.userId"
         [subtitle]="subtitle()"
      >
         <ng-template chatBlockFull>
            <div class="cwc">
               @defer (on viewport) {
                  @if (slidingBlock(); as s) {
                     <regor-sliding-word-cloud
                        [userId]="s.userId"
                        [days]="s.days"
                        [maxOffsetDays]="s.maxOffsetDays"
                        [hungarianStem]="s.hungarianStem"
                     />
                  } @else {
                     <regor-cadre-word-cloud
                        [userId]="b.userId"
                        [detached]="true"
                        [initialDays]="b.days"
                        [hungarianStem]="b.hungarianStem"
                     />
                  }
               } @placeholder {
                  <div class="cwc-placeholder" aria-hidden="true"></div>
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

      .cwc {
         // The drawing's height follows the block's width, so wider blocks draw bigger words. Every cloud of a row
         // gets the same height, and the sliding cloud keeps it while it plays. Never scrolls: the cloud is drawn to
         // fit.
         --cwc-h: clamp(14rem, 55cqi, 36rem);

         container-type: inline-size;
         min-width: 0;

         // The cadre sheet's cloud keeps its proportions inside the box.
         ::ng-deep .wc-cloud {
            height: var(--cwc-h);
         }

         // The sliding cloud has a fixed height: the drawing plus its search row (46 px, see WordCloudViewComponent).
         ::ng-deep regor-sliding-word-cloud {
            --wc-fixed-height: calc(var(--cwc-h) + 46px);
         }

         // The loading state is as tall as the drawing will be, so the block does not jump.
         ::ng-deep .wc-placeholder {
            height: var(--cwc-h);
         }

         // The cadre sheet's section is a card of its own; inside the chat its frame would double up.
         ::ng-deep .wc-section {
            margin: 0;
            padding: 0;
            border: 0;
            background: none;
            box-shadow: none;
         }

         // The block's header already says "Szófelhő"; only the period (and the slide offset) stays from the title.
         ::ng-deep .wc-title {
            gap: 0;
            font-size: 0;

            > fa-icon {
               display: none;
            }

            .wc-window {
               margin-left: 0;
               font-size: 0.72rem;
            }
         }
      }

      // About as tall as the loaded cloud (period, slider, search and the drawing).
      .cwc-placeholder {
         height: calc(var(--cwc-h) + 6rem);
         border-radius: 0.8rem;
         background: rgba(var(--bs-primary-rgb), 0.05);
      }
   `,
   imports: [CadreWordCloudComponent, SlidingWordCloudComponent, ChatBlockComponent, ChatBlockFullDirective],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatWordCloudComponent extends ChatBlockBase<ChatWordCloud | ChatSlidingWordCloud> {
   /** A `slidingWordClouds` block: the cloud slides through time. */
   public readonly sliding = input(false);

   protected readonly slidingBlock = computed(() =>
      this.sliding() ? (this.block() as ChatSlidingWordCloud) : null,
   );

   protected readonly subtitle = computed(() => {
      const days = this.block().days;
      if (this.sliding()) return `${days ?? 5} napos ablak · időben csúszó`;
      return days ? `elmúlt ${days} nap` : '';
   });
}
