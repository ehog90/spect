import { Component, input, computed, inject, output } from '@angular/core';
import { Comment } from '@app/types/comment.type';
import { LegacyMedia, Media, MediaLinkSource } from '@app/types/media.type';
import { transformLinksInHtml } from '@helpers/link-badge.helper';
import { removeMediaUrlsFromHtml } from '@helpers/media-link.helper';
import { CommonModule } from '@angular/common';
import { ForumColoringDirective } from '@app/directives/forum-coloring.directive';
import { StillImageComponent } from '@components/still-image/still-image.component';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { SafeHtmlPipe } from '@pipes/safe-html.pipe';
import { MediaDataService } from '@services/data/media-data.service';

function escapeRegExp(value: string): string {
   return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

@Component({
   selector: 'regor-comment-body',
   templateUrl: './comment-body.component.html',
   styleUrls: ['./comment-body.component.scss'],
   imports: [CommonModule, ForumColoringDirective, StillImageComponent, FaIconComponent, SafeHtmlPipe],
   host: { '[class.compact]': 'compact()' },
})
export class CommentBodyComponent {
   private readonly mediaDataService = inject(MediaDataService);
   public comment = input.required<Comment>();
   public forumBackground = input('');
   public forumForeground = input('');
   public blocking = input(false);
   public highlights = input<string[] | null>(null);
   public animatedImagesEnabled = input(false);
   public compact = input(false);
   public mediaClicked = output<Media>();

   public hasExcessiveLineBreaks = computed(() => {
      const rawMessage = this.comment().commentBody.message.raw;
      let lineBreakCount = 0;
      for (let index = 0; index < rawMessage.length; index++) {
         if (rawMessage[index] === '\r' || rawMessage[index] === '\n') {
            lineBreakCount++;
            if (rawMessage[index] === '\r' && rawMessage[index + 1] === '\n') {
               index++;
            }
            if (lineBreakCount >= 10) {
               return true;
            }
         }
      }
      return false;
   });

   public formattedCommentMessage = computed(() => {
      const mediaSources: MediaLinkSource[] = [
         ...(this.comment().images ?? []).map((image) => ({ url: image.resolvedUrl, name: image.name })),
         ...(this.comment().unsavedMedia ?? [])
            .filter((media) => this.isMediaSupported(media))
            .map((media) => ({ url: media.resolvedUrl, thumbnailUrl: media.thumbnailUrl })),
      ];
      let highlightedMessage = removeMediaUrlsFromHtml(this.comment().commentBody.message.formatted, mediaSources);
      const linkStyle = `style="color: ${this.forumForeground()}; font-weight: bold; text-decoration: underline"`;
      const linkRegexToReplace = new RegExp('<a ', 'gi');
      highlightedMessage = highlightedMessage.replace(linkRegexToReplace, '<a ' + linkStyle);

      if (this.highlights()) {
         const highlightStyle = `style="background-color: ${this.forumForeground()}; color: ${this.forumBackground()}"`;
         for (const highlight of this.highlights()!) {
            if (highlight) {
               const regexToReplace = new RegExp(`${escapeRegExp(highlight)}(?![^<]*?<\\/a>)`, 'gi');
               highlightedMessage = highlightedMessage.replace(
                  regexToReplace,
                  '<span class="highlight" ' + highlightStyle + '>$&</span>',
               );
            }
         }
      }
      return transformLinksInHtml(highlightedMessage);
   });

   public isMediaSupported(media: LegacyMedia): boolean {
      return media.disqusMediaType === '1' || media.disqusMediaType === '2' || media.disqusMediaType === '3';
   }

   public getSavedImageUrl(image: Media): string {
      return this.mediaDataService.getSavedMediaSrc(image, true);
   }

   public displayMedia(media: Media): void {
      this.mediaClicked.emit(media);
   }
}
