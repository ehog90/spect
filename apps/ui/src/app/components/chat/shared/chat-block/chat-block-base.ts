import { Directive, computed, input } from '@angular/core';
import type { ChatBlockContext } from '@app/types/chat.type';

/**
 * What every source block component has: its block (the parameters the answer sent) and its context (view state
 * owned by the source list). Blocks render their views inside `regor-chat-block` and gate their loading on `enabled`.
 */
@Directive()
export abstract class ChatBlockBase<B> {
   public readonly block = input.required<B>();
   public readonly ctx = input.required<ChatBlockContext>();

   /** Data may load: the block was opened at some point and is not waiting for a manual load. */
   protected readonly enabled = computed(() => this.ctx().active() && !this.ctx().dormant());

   /** Opens a user's cadre sheet. */
   public openUser(userId: string): void {
      this.ctx().openUser(userId);
   }
}
