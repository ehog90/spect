import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { ChatCadreSheet, ChatHeatmap, ChatThread, ChatWordCloud } from '@app/types/chat.type';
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
import { ChatHeatmapComponent } from './chat-heatmap.component';
import { ForumGlyphComponent } from '../forum-glyph/forum-glyph.component';

/** Comments listed before "még N". */
const COMMENTS_PREVIEW = 3;
/** Pictures shown before "még N". */
const MEDIA_PREVIEW = 12;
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
      ChatHeatmapComponent,
   ],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatEntitiesComponent {
   public readonly users = input<User[]>([]);
   public readonly threads = input<ChatThread[]>([]);
   public readonly comments = input<Comment[]>([]);
   public readonly media = input<Media[]>([]);
   public readonly cadreSheets = input<ChatCadreSheet[]>([]);
   public readonly wordClouds = input<ChatWordCloud[]>([]);
   public readonly heatmaps = input<ChatHeatmap[]>([]);

   private readonly mediaData = inject(MediaDataService);
   private readonly modal = inject(ModalWindowService);

   /** Same setting as the regular comments: GIFs stay still unless the user turned animation on. */
   public readonly animatedImages = inject(Store).selectSignal(SettingsState.getAnimatedImagesEnabled);
   public readonly showAllComments = signal(false);
   public readonly showAllMedia = signal(false);

   public readonly visibleMedia = computed(() =>
      this.showAllMedia() ? this.media() : this.media().slice(0, MEDIA_PREVIEW),
   );
   public readonly hiddenMedia = computed(() => this.media().length - this.visibleMedia().length);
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

   /** One of the answer's pictures in the viewer, paging through all of them. */
   public openMediaBlock(image: Media): Promise<void> {
      return this.openViewer(image, this.media());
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
