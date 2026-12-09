import {
   ChangeDetectionStrategy,
   Component,
   ElementRef,
   Injector,
   afterNextRender,
   computed,
   contentChild,
   inject,
   input,
   viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { IconName } from '@fortawesome/fontawesome-svg-core';
import type { ChatBlockContext } from '@app/types/chat.type';
import { ForumGlyphComponent } from '../../../forum-glyph/forum-glyph.component';
import { UserBadgeComponent } from '../../../user-badge/user-badge.component';
import { ChatCollapseDirective } from '../chat-collapse.directive';
import { ChatBlockCompactDirective, ChatBlockFullDirective } from './chat-block-views.directive';

/** Keep in sync with the frame's `$view-duration`. */
const VIEW_DURATION_MS = 320;
const VIEW_EASING = 'cubic-bezier(0.2, 0.7, 0.3, 1)';

/**
 * The frame every source block of a chat answer shares: a header (the user's badge or the block's icon, its kind
 * and subtitle as the fold toggle, the condensed / full switch, "Frissítés") over a collapsible body.
 *
 * The block declares its views as templates: `<ng-template chatBlockFull>` and, optionally,
 * `<ng-template chatBlockCompact>`. They are rendered only once the block is active (opened at some point) and not
 * dormant: a restored answer's block shows a "Betöltés" panel instead and loads nothing until it is used. Switching
 * views tweens the body's height and fades the new view in; a refresh renders the view again.
 *
 * Everything stateful comes from `ctx`, which the source list owns and saves with the message.
 */
@Component({
   selector: 'regor-chat-block',
   templateUrl: './chat-block.component.html',
   styleUrl: './chat-block.component.scss',
   imports: [
      NgTemplateOutlet,
      FaIconComponent,
      ForumGlyphComponent,
      UserBadgeComponent,
      ChatCollapseDirective,
   ],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatBlockComponent {
   private readonly injector = inject(Injector);

   public readonly ctx = input.required<ChatBlockContext>();
   /** Upper-case label of the block's kind: "Upvote-ok", "Hőtérkép". */
   public readonly kind = input.required<string>();
   public readonly subtitle = input('');
   /** Tooltip of the subtitle, such as the whole range of a period. */
   public readonly subtitleTitle = input<string | null>(null);
   /** `regorfrog` draws the frog. */
   public readonly icon = input<IconName | 'regorfrog'>('layer-group');
   /** The user the block is about: a badge that opens the cadre sheet leads the header. */
   public readonly userId = input<string | null>(null);
   /** The forum the block is about: its glyph replaces the icon when there is no user. */
   public readonly forumId = input<string | null>(null);
   /** Data is loading: the refresh button spins and waits. */
   public readonly loading = input(false);
   /** Data is streaming in: a light sweeps along the frame. */
   public readonly live = input(false);
   public readonly refreshable = input(true);
   public readonly ariaLabel = input<string | null>(null);

   protected readonly fullView = contentChild.required(ChatBlockFullDirective);
   protected readonly compactView = contentChild(ChatBlockCompactDirective);
   private readonly views = viewChild<ElementRef<HTMLElement>>('views');

   protected readonly showCompact = computed(() => !!this.compactView() && this.ctx().compact());
   protected readonly viewTemplate = computed(() =>
      this.showCompact() ? this.compactView()!.template : this.fullView().template,
   );

   /** Switches between the condensed and the full view, tweening the body from one height to the other. */
   protected toggleCompact(): void {
      const element = this.views()?.nativeElement;
      const from = element?.getBoundingClientRect().height ?? 0;
      this.ctx().setCompact(!this.ctx().compact());
      if (!element || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      afterNextRender(
         () => {
            const to = element.getBoundingClientRect().height;
            if (Math.abs(to - from) < 1) return;
            element.style.overflow = 'hidden';
            const animation = element.animate([{ height: `${from}px` }, { height: `${to}px` }], {
               duration: VIEW_DURATION_MS,
               easing: VIEW_EASING,
            });
            const done = () => (element.style.overflow = '');
            animation.onfinish = done;
            animation.oncancel = done;
         },
         { injector: this.injector },
      );
   }
}
