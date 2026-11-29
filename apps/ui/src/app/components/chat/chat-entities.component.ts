import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { EssentialDataService } from '@services/data/essential-data.service';
import { RouterLink } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type {
   ChatCadreSheet,
   ChatCommentSearch,
   ChatForumActivity,
   ChatHeatmap,
   ChatThread,
   ChatUserImages,
   ChatSlidingWordCloud,
   ChatWordCloud,
} from '@app/types/chat.type';
import type { Comment } from '@app/types/comment.type';
import type { Media } from '@app/types/media.type';
import type { User } from '@app/types/user.type';
import { ProfilePictureDirective } from '@app/directives/profile-picture.directive';
import { FormatToNowPipe } from '@app/pipes/format-to-now.pipe';
import { ModalWindowService } from '@services/modal-window.service';
import { CompactCommentComponent } from '../common/compact-comment/compact-comment.component';
import { UserBadgeComponent } from '../user-badge/user-badge.component';
import { CadreWordCloudComponent } from '../cadre-sheets/word-cloud/cadre-word-cloud.component';
import { SlidingWordCloudComponent } from '../cadre-sheets/word-cloud/sliding-word-cloud.component';
import { ChatCommentSearchComponent } from './chat-comment-search.component';
import { ChatHeatmapComponent } from './chat-heatmap.component';
import { ChatUserImagesComponent } from './chat-user-images.component';
import { ForumRelations3dComponent } from '../interactions/forum-relations-3d/forum-relations-3d.component';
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
      CompactCommentComponent,
      UserBadgeComponent,
      CadreWordCloudComponent,
      SlidingWordCloudComponent,
      ChatHeatmapComponent,
      ChatCommentSearchComponent,
      ChatUserImagesComponent,
      ForumRelations3dComponent,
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
   public readonly commentSearches = input<ChatCommentSearch[]>([]);
   public readonly regoringSearches = input<ChatCommentSearch[]>([]);
   public readonly forumActivities = input<ChatForumActivity[]>([]);

   /** Identity of a search block: the same query is the same block, so its stream is not restarted. */
   public searchKey(search: ChatCommentSearch): string {
      return JSON.stringify([search.query, search.userIds, search.forumIds, search.limit]);
   }

   private readonly modal = inject(ModalWindowService);
   private readonly watchedForums = toSignal(inject(EssentialDataService).getWatchedForums(), { initialValue: [] });

   /** Name of a forum by its id; the id itself until the forums are loaded or when it is unknown. */
   public readonly forumName = computed(() => {
      const names = new Map(this.watchedForums().map((forum) => [forum.disqusID, forum.name]));
      return (forumId: string) => names.get(forumId) || forumId;
   });

   public readonly showAllComments = signal(false);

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

   private async openViewer(image: Media, all: Media[]): Promise<void> {
      // Loaded on demand, as in CommentComponent, so the viewer is fetched only when a picture is opened.
      const { MediaModalViewComponent } =
         await import('@components/media/media-modal-view/media-modal-view.component');
      const dialog = this.modal.showModalWindow(MediaModalViewComponent, {}, 'xl', 'Média');
      dialog.setMedia(image, all);
   }
}
