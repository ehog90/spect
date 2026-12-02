import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { ProfilePictureDirective } from '@app/directives/profile-picture.directive';
import { WithUserStatus } from '@app/mixins/with-user-status';

/**
 * A user's profile picture and name as shown everywhere else: the custom name, then the first other name, then the
 * Disqus name. Until the user is loaded (or when unknown) the `fallback` name shows, for example the display name a
 * chat block carries. Without `showName` only the picture shows, with the name as its tooltip.
 */
@Component({
   selector: 'regor-chat-voter',
   template: `
      @if (showAvatar()) {
         <span class="cv-avatar" [title]="showName() ? '' : name()">
            @if (picture(); as userName) {
               <img [regorProfilePicture]="userName" pictureTarget="SRC" loading="lazy" alt="" />
            } @else {
               <fa-icon [icon]="['fas', isUserDeleted() ? 'trash' : 'user']" />
            }
         </span>
      }
      @if (showName()) {
         <span class="cv-name">{{ name() }}</span>
      }
   `,
   styles: `
      :host {
         display: inline-flex;
         align-items: center;
         gap: 0.45rem;
         min-width: 0;
      }

      .cv-avatar {
         display: inline-flex;
         flex: 0 0 auto;
         align-items: center;
         justify-content: center;
         width: var(--cv-size, 1.6rem);
         height: var(--cv-size, 1.6rem);
         overflow: hidden;
         border-radius: 50%;
         background: rgba(var(--bs-primary-rgb), 0.14);
         box-shadow: var(--cv-ring, none);
         font-size: 0.62rem;

         img {
            width: 100%;
            height: 100%;
            object-fit: cover;
         }
      }

      .cv-name {
         min-width: 0;
         overflow: hidden;
         text-overflow: ellipsis;
         white-space: nowrap;
      }
   `,
   imports: [FaIconComponent, ProfilePictureDirective],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatVoterComponent extends WithUserStatus {
   public override userId = model.required<string>();
   public readonly fallback = input<string | null>(null);
   public readonly showAvatar = input(true);
   public readonly showName = input(true);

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

   /** The Disqus user name the picture is loaded by; none for deleted users or before the user is loaded. */
   public readonly picture = computed(() => {
      const user = this.userStatus();
      return user && user.status !== 'DELETED' ? user.lastKnownNames?.userName || null : null;
   });
}
