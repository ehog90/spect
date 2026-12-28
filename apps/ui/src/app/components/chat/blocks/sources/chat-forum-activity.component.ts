import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import type { ChatForumActivity } from '@app/types/chat.type';
import { EssentialDataService } from '@services/data/essential-data.service';
import { ForumInteractionMesh3dComponent } from '../../../interactions/forum-interaction-mesh-3d/forum-interaction-mesh-3d.component';
import { ChatBlockBase } from '../../shared/chat-block/chat-block-base';
import { ChatBlockComponent } from '../../shared/chat-block/chat-block.component';
import { ChatBlockFullDirective } from '../../shared/chat-block/chat-block-views.directive';

/** A `forumActivities` block: who interacts with whom on a forum, as the 3D mesh, drawn once scrolled into view. */
@Component({
   selector: 'regor-chat-forum-activity',
   template: `
      @let b = block();
      <regor-chat-block
         [ctx]="ctx()"
         kind="Fórum-aktivitás"
         [forumId]="b.forumId"
         [subtitle]="forumName() + ' · ' + b.days + ' nap'"
      >
         <ng-template chatBlockFull>
            @defer (on viewport) {
               <regor-forum-interaction-mesh-3d
                  [minimal]="true"
                  [forumId]="b.forumId"
                  [daysBack]="b.days"
                  [insightsOpen]="false"
               />
            } @placeholder {
               <div class="cfa-placeholder" aria-hidden="true"></div>
            }
         </ng-template>
      </regor-chat-block>
   `,
   styles: `
      :host {
         display: block;
         min-width: 0;
      }

      // As tall as the minimal mesh (see ForumInteractionMesh3dComponent), so the answer does not jump.
      .cfa-placeholder {
         height: clamp(20rem, 55vh, 34rem);
         border-radius: 0.8rem;
         background: rgba(var(--bs-primary-rgb), 0.05);
      }
   `,
   imports: [ForumInteractionMesh3dComponent, ChatBlockComponent, ChatBlockFullDirective],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatForumActivityComponent extends ChatBlockBase<ChatForumActivity> {
   private readonly forums = toSignal(inject(EssentialDataService).getWatchedForums(), { initialValue: [] });

   protected readonly forumName = computed(() => {
      const forumId = this.block().forumId;
      return this.forums().find((forum) => forum.disqusID === forumId)?.name || forumId;
   });
}
