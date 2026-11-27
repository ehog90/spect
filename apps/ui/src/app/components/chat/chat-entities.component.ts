import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { ChatThread } from '@app/types/chat.type';
import type { Comment } from '@app/types/comment.type';
import type { User } from '@app/types/user.type';
import { ProfilePictureDirective } from '@app/directives/profile-picture.directive';
import { FormatToNowPipe } from '@app/pipes/format-to-now.pipe';
import { CommentComponent } from '../comment/comment.component';
import { ForumGlyphComponent } from '../forum-glyph/forum-glyph.component';

/** Comments listed before "még N". */
const COMMENTS_PREVIEW = 3;
/** The API sends a default date (year 1) when it only knows a thread through a comment. */
const KNOWN_DATE_FROM = Date.UTC(2000, 0, 1);

/** The users, threads and comments an answer is about: compact sources under the text. */
@Component({
   selector: 'regor-chat-entities',
   templateUrl: './chat-entities.component.html',
   styleUrls: ['./chat-entities.component.scss'],
   imports: [
      RouterLink,
      FaIconComponent,
      ProfilePictureDirective,
      FormatToNowPipe,
      CommentComponent,
      ForumGlyphComponent,
   ],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatEntitiesComponent {
   public readonly users = input<User[]>([]);
   public readonly threads = input<ChatThread[]>([]);
   public readonly comments = input<Comment[]>([]);

   public readonly showAllComments = signal(false);
   /** Comments opened into the full comment view. */
   public readonly expanded = signal<ReadonlySet<string>>(new Set());

   public readonly visibleComments = computed(() =>
      this.showAllComments() ? this.comments() : this.comments().slice(0, COMMENTS_PREVIEW),
   );
   public readonly hiddenComments = computed(() => this.comments().length - this.visibleComments().length);

   public userName(user: User): string {
      return user.customName || user.lastKnownNames?.displayName || user.userId;
   }

   /** Null for the placeholder dates of threads that were only seen through a comment. */
   public knownDate(value: Date | string | null | undefined): Date | null {
      if (!value) return null;
      const date = new Date(value);
      return date.getTime() > KNOWN_DATE_FROM ? date : null;
   }

   public isExpanded(comment: Comment): boolean {
      return this.expanded().has(comment.commentBody.disqusId);
   }

   public toggle(comment: Comment): void {
      const id = comment.commentBody.disqusId;
      this.expanded.update((set) => {
         const next = new Set(set);
         if (!next.delete(id)) next.add(id);
         return next;
      });
   }
}
