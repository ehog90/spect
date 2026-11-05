import { Component, input, computed } from '@angular/core';
import { Comment } from '@app/types/comment.type';
import { WatchedForum } from '@app/types/forum.type';
import { dereferLink, getDiscussionUrlFromComment, getDiscussionUrlWithCommentAnchor } from '@helpers/string.helper';
import { ForumColoringDirective } from '@app/directives/forum-coloring.directive';
import { ForumGlyphComponent } from '@components/forum-glyph/forum-glyph.component';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { CommonModule } from '@angular/common';

@Component({
   selector: 'regor-comment-header',
   templateUrl: './comment-header.component.html',
   styleUrls: ['./comment-header.component.scss'],
   imports: [ForumColoringDirective, ForumGlyphComponent, FaIconComponent, CommonModule],
})
export class CommentHeaderComponent {
   public comment = input.required<Comment>();
   public watchedForum = input<WatchedForum | null>(null);
   public forumBackground = input('');
   public forumForeground = input('');
   public disqusDereferer = input(false);

   public discussionUrl = computed(() => {
      const link = getDiscussionUrlFromComment(this.comment());
      return this.disqusDereferer() ? dereferLink(link) : link;
   });

   public disqusPageLink = computed(() => {
      const link = this.comment().threadBody.link;
      return this.disqusDereferer() ? dereferLink(link) : link;
   });
}
