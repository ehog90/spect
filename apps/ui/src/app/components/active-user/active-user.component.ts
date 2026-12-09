import { Component, computed, input, output } from '@angular/core';
import { User } from '@app/types/user.type';
import { agoLabel } from '@helpers/ago-label';
import { ProfilePictureDirective } from '../../directives/profile-picture.directive';

const FRESH_SECONDS = 60;

@Component({
   selector: 'regor-active-user',
   template: `
      <button
         type="button"
         class="au"
         [class.au-loading]="user() === undefined"
         [class.au-fresh]="fresh()"
         [class.au-deleted]="user()?.status === 'DELETED'"
         [attr.aria-label]="name() + ', ' + ago()"
         (click)="opened.emit(userId())"
      >
         <span class="au-avatar" [regorProfilePicture]="userName()" pictureTarget="BG">
            @if (!userName()) {
               <span class="au-initial">{{ initial() }}</span>
            }
         </span>
         <span class="au-texts">
            <span class="au-name">{{ name() }}</span>
            <span class="au-sub">{{ userName() ? '@' + userName() : '' }}</span>
         </span>
         <span class="au-ago">{{ ago() }}</span>
      </button>
   `,
   styleUrls: ['./active-user.component.scss'],
   imports: [ProfilePictureDirective],
})
export class ActiveUserComponent {
   public readonly userId = input.required<string>();
   /** `undefined` while loading, `null` when the user could not be found. */
   public readonly user = input<User | null | undefined>(undefined);
   public readonly lastActiveAt = input.required<string>();
   public readonly now = input.required<number>();
   public readonly opened = output<string>();

   public readonly userName = computed(() => this.user()?.lastKnownNames?.userName);
   public readonly name = computed(() => {
      const user = this.user();
      return user?.customName || user?.lastKnownNames?.displayName || (user === null ? this.userId() : '');
   });
   public readonly initial = computed(() => (this.name() || '?').charAt(0).toUpperCase());
   public readonly ago = computed(() => agoLabel(this.lastActiveAt(), this.now()));
   public readonly fresh = computed(
      () => this.now() - new Date(this.lastActiveAt()).getTime() < FRESH_SECONDS * 1000,
   );
}
