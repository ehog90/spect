import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type {
   ChatCadreSheet,
   ChatHeatmap,
   ChatThread,
   ChatUserImages,
   ChatSlidingWordCloud,
   ChatWordCloud,
} from '@app/types/chat.type';
import type { Comment } from '@app/types/comment.type';
import type { LegacyMedia, Media } from '@app/types/media.type';
import type { User } from '@app/types/user.type';
import { ProfilePictureDirective } from '@app/directives/profile-picture.directive';
import { FormatToNowPipe } from '@app/pipes/format-to-now.pipe';
import { getDiscussionUrlWithCommentAnchor } from '@helpers/string.helper';
import { Store } from '@ngxs/store';
import { MediaDataService } from '@services/data/media-data.service';
import { ModalWindowService } from '@services/modal-window.service';
import { SettingsState } from '@app/store/settings/settings.state';
import { StillImageComponent } from '../still-image/still-image.component';
import { UserBadgeComponent } from '../user-badge/user-badge.component';
import { CadreWordCloudComponent } from '../cadre-sheets/word-cloud/cadre-word-cloud.component';
import { SlidingWordCloudComponent } from '../cadre-sheets/word-cloud/sliding-word-cloud.component';
import { ChatHeatmapComponent } from './chat-heatmap.component';
import { ChatUserImagesComponent } from './chat-user-images.component';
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
      ForumGlyphComponent,
      StillImageComponent,
      UserBadgeComponent,
      CadreWordCloudComponent,
      SlidingWordCloudComponent,
      ChatHeatmapComponent,
      ChatUserImagesComponent,
   ],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatEntitiesComponent {
   public readonly users = input<User[]>([]);
   public readonly threads = input<ChatThread[]>([]);
   public readonly comments = input<Comment[]>([]);
   public readonly userImages = input<ChatUserImages[]>([]);
   public readonly cadreSheets = input<ChatCadreSheet[]>([]);
   public readonly wordClouds = input<ChatWordCloud[]>([]);
   public readonly slidingWordClouds = input<ChatSlidingWordCloud[]>([]);
   public readonly heatmaps = input<ChatHeatmap[]>([]);

   private readonly mediaData = inject(MediaDataService);
   private readonly modal = inject(ModalWindowService);

   /** Same setting as the regular comments: GIFs stay still unless the user turned animation on. */
   public readonly animatedImages = inject(Store).selectSignal(SettingsState.getAnimatedImagesEnabled);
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

   /** The comment on Disqus, scrolled to it. */
   public disqusUrl(comment: Comment): string {
      return getDiscussionUrlWithCommentAnchor(comment);
   }

   public thumbnail(image: Media): string {
      return this.mediaData.getSavedMediaSrc(image, true);
   }

   /** Disqus media the backend has not saved yet: pictures (1, 2) and videos (3); the rest has no thumbnail. */
   public linkedMedia(comment: Comment): LegacyMedia[] {
      return (comment.unsavedMedia ?? []).filter((m) => ['1', '2', '3'].includes(m.disqusMediaType));
   }

   /** A picture of a `userImages` block in the viewer, paging through that block's pictures. */
   public openBlockImage(event: { image: Media; all: Media[] }): Promise<void> {
      return this.openViewer(event.image, event.all);
   }

   /** "Utolsó 5 GIF", "Utolsó 12 kép". */
   public imagesTitle(block: ChatUserImages): string {
      const noun = block.imageKind === 'ANIMATED' ? 'GIF' : block.imageKind === 'STATIC' ? 'állókép' : 'kép';
      return `Utolsó ${block.limit || 12} ${noun}`;
   }

   /** The cadre sheet in the side panel, as from a comment's menu. */
   public async openCadreSheet(userId: string): Promise<void> {
      const { CadreSheetComponent } =
         await import('@components/cadre-sheets/cadre-sheet/cadre-sheet.component');
      this.modal.showModalWindow(
         CadreSheetComponent,
         { displayedInDialog: true, userId },
         'side',
         'Káderlap',
      );
   }

   /** The picture viewer, the same one the regular comments open. */
   public openImage(image: Media, comment: Comment): Promise<void> {
      return this.openViewer(image, comment.images ?? []);
   }

   private async openViewer(image: Media, all: Media[]): Promise<void> {
      // Loaded on demand, as in CommentComponent, so the viewer is fetched only when a picture is opened.
      const { MediaModalViewComponent } =
         await import('@components/media/media-modal-view/media-modal-view.component');
      const dialog = this.modal.showModalWindow(MediaModalViewComponent, {}, 'xl', 'Média');
      dialog.setMedia(image, all);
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
