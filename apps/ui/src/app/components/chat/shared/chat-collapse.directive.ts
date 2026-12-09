import { DestroyRef, Directive, effect, inject, input, signal, untracked } from '@angular/core';

/** Keep in sync with `$collapse-duration` in _chat-collapse.scss. */
const DURATION_MS = 280;

/**
 * The body of a collapsible source card. Closed, it folds to no height and is `inert`, so its links and buttons are
 * out of the tab order. The content stays rendered either way: a reopened card keeps its state (a running search,
 * the word cloud's period, the 3D view's camera). Its element needs a single child wrapping the content; the styles
 * are the `collapse-body` mixin of _chat-collapse.scss.
 */
@Directive({
   selector: '[regorChatCollapse]',
   host: {
      class: 'collapse-body',
      '[class.collapse-closed]': '!open()',
      // The content is clipped only while it folds or unfolds, so a focus ring or a tooltip is not cut off.
      '[class.collapse-moving]': 'moving()',
      '[attr.inert]': 'open() ? null : ""',
   },
})
export class ChatCollapseDirective {
   /** Whether the body is shown. */
   public readonly open = input.required<boolean>({ alias: 'regorChatCollapse' });

   protected readonly moving = signal(false);
   private timer: ReturnType<typeof setTimeout> | null = null;

   constructor() {
      let first = true;
      effect(() => {
         this.open();
         // The first value is the initial state, not a change: nothing moves.
         if (first) {
            first = false;
            return;
         }
         untracked(() => this.startMoving());
      });
      inject(DestroyRef).onDestroy(() => this.clearTimer());
   }

   private startMoving(): void {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      this.clearTimer();
      this.moving.set(true);
      this.timer = setTimeout(() => {
         this.timer = null;
         this.moving.set(false);
      }, DURATION_MS + 40);
   }

   private clearTimer(): void {
      if (this.timer !== null) {
         clearTimeout(this.timer);
         this.timer = null;
      }
   }
}
