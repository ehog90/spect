import { NgStyle } from '@angular/common';
import { Component, computed, input, output, signal, viewChild } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { AvatarImageDirective } from '@app/directives/avatar-image.directive';
import { User } from '@app/types/user.type';

import { CommentBlockChipComponent } from '../comment-block-chip/comment-block-chip.component';
import { CommentTimeComponent } from '../comment-time/comment-time.component';
import { CommentVoterStackComponent } from '../comment-voter-stack/comment-voter-stack.component';

/**
 * Commenter avatar, name and comment time, with the voters stacked underneath; tinted by the avatar's own colours
 * once it has loaded.
 */
@Component({
   selector: 'regor-comment-user-badge',
   templateUrl: './comment-user-badge.component.html',
   styleUrls: ['./comment-user-badge.component.scss'],
   imports: [
      NgStyle,
      FaIconComponent,
      CommentBlockChipComponent,
      CommentTimeComponent,
      CommentVoterStackComponent,
      AvatarImageDirective,
   ],
   host: { '[class.compact]': 'compact()' },
})
export class CommentUserBadgeComponent {
   /** Smaller avatar and text, with the name and the time on one line. */
   public readonly compact = input(false);
   public readonly user = input<User | null | undefined>(null);
   public readonly fallbackName = input('');
   public readonly time = input.required<Date>();
   /** Forum foreground colour, used until (or unless) the avatar palette is available. */
   public readonly foreground = input<string | null>(null);
   public readonly blocked = input(false);
   public readonly upvoters = input<string[]>([]);
   public readonly downvoters = input<string[]>([]);
   public readonly votesVisible = input(false);
   public readonly votesToggled = output();

   public readonly customNameDisplayed = signal(true);
   public readonly isDeleted = computed(() => this.user()?.status === 'DELETED');
   public readonly displayName = computed(() => {
      const user = this.user();
      if (this.customNameDisplayed() && user?.customName) {
         return user.customName;
      }
      return user?.lastKnownNames?.displayName || this.fallbackName();
   });

   public readonly userName = computed(() => this.user()?.lastKnownNames?.userName);
   private readonly avatar = viewChild(AvatarImageDirective);
   public readonly avatarLoaded = computed(() => this.avatar()?.loaded() ?? false);
   public readonly palette = computed(() =>
      !this.blocked() && !this.isDeleted() && this.avatarLoaded() ? (this.avatar()?.palette() ?? null) : null,
   );
   public readonly textColor = computed(() => this.palette()?.light ?? this.foreground());
   public readonly avatarStyles = computed(() => {
      const color = this.palette()?.light ?? this.foreground() ?? 'initial';
      const styles: Record<string, string> = {
         border: `.18em solid ${color}`,
      };
      if (!this.avatarLoaded()) {
         const fill = color === 'initial' ? '#ffffff' : color;
         const glyph = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="7.75" r="4" fill="${fill}"/><path d="M4 20.25c0-4.4 3.6-7.2 8-7.2s8 2.8 8 7.2z" fill="${fill}"/></svg>`;
         styles['background-image'] = `url("data:image/svg+xml,${encodeURIComponent(glyph)}")`;
      }
      return styles;
   });

   public toggleCustomNameDisplayed(): void {
      this.customNameDisplayed.update((value) => !value);
   }
}
