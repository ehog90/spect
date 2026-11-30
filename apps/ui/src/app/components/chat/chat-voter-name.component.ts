import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { WithUserStatus } from '@app/mixins/with-user-status';

/**
 * A user's name as shown everywhere else: the custom name, then the first other name, then the Disqus name. Until the
 * user is loaded (or when unknown) the `fallback` shows, for example the display name the chat block carries.
 */
@Component({
   selector: 'regor-chat-voter-name',
   template: `{{ name() }}`,
   styles: `
      :host {
         display: inline;
         min-width: 0;
      }
   `,
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatVoterNameComponent extends WithUserStatus {
   public override userId = model.required<string>();
   public readonly fallback = input<string | null>(null);

   public readonly name = computed(() => {
      const user = this.userStatus();
      return (
         user?.customName ||
         user?.otherNames?.[0] ||
         user?.lastKnownNames?.displayName ||
         this.fallback() ||
         this.userId()
      );
   });
}
