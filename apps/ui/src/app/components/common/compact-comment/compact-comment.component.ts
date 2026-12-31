import { Component, computed, effect, inject, input, linkedSignal, output, signal, viewChild } from '@angular/core';
import { WithUserStatus } from '@app/mixins/with-user-status';
import { SwipeableDirective } from '@app/directives/swipeable.directive';
import { Comment } from '@app/types/comment.type';
import { VisualData } from '@app/types/forum.type';
import { Media } from '@app/types/media.type';
import { AvatarPalette } from '@app/utils/avatar-palette';
import { readPrimaryPalette } from '@app/utils/primary-palette';
import { commentToSpeech } from '@app/utils/speech-safe-text';
import { SpeechState } from '@app/store/speech/speech.state';
import { GenericState } from '@app/store/generic/generic.state';
import { SettingsState } from '@app/store/settings/settings.state';
import { CadreSheetComponent } from '@components/cadre-sheets/cadre-sheet/cadre-sheet.component';
import { CommentActionsComponent } from '@components/comment/comment-actions/comment-actions.component';
import { CommentBodyComponent } from '@components/comment/comment-body/comment-body.component';
import { SwipeOverlayComponent } from '@components/common/swipe-overlay/swipe-overlay.component';
import { HeatmapDialogComponent } from '@components/heatmap/heatmap-dialog/heatmap-dialog.component';
import { DisqusIconComponent } from '@components/icons/disqus-icon/disqus-icon.component';
import { LastByUserComponent } from '@components/last-by-user/last-by-user.component';
import { MediaContainerComponent } from '@components/media/media-container/media-container.component';
import { MediaModalViewComponent } from '@components/media/media-modal-view/media-modal-view.component';
import { SvgGlyphComponent } from '@components/svg-glyph/svg-glyph.component';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { dereferLink, getDiscussionUrlWithCommentAnchor } from '@helpers/string.helper';
import { Store } from '@ngxs/store';
import { ModalWindowService } from '@services/modal-window.service';

const EXCESSIVE_LINE_BREAKS = 10;
/** The theme's primary palette is read from CSS once per theme, not once per comment. */
const primaryPaletteByTheme = new Map<string, AvatarPalette>();

function hasExcessiveLineBreaks(raw: string): boolean {
   return (raw.match(/\r\n|\r|\n/g)?.length ?? 0) >= EXCESSIVE_LINE_BREAKS;
}

/**
 * Slim comment card shared by the thread view (chronology) and the chat. It is tinted by the commenter's avatar palette (like the
 * user badge) instead of the forum colours, and keeps the swipe gestures of the regular comment.
 */
@Component({
   selector: 'regor-compact-comment',
   templateUrl: './compact-comment.component.html',
   styleUrls: ['./compact-comment.component.scss'],
   imports: [
      CommentActionsComponent,
      CommentBodyComponent,
      SwipeableDirective,
      SwipeOverlayComponent,
      SvgGlyphComponent,
      DisqusIconComponent,
      FaIconComponent,
   ],
})
export class CompactCommentComponent extends WithUserStatus {
   private readonly modalWindowService = inject(ModalWindowService);
   private readonly store = inject(Store);
   private readonly actions = viewChild(CommentActionsComponent);

   public readonly comment = input.required<Comment>();

   constructor() {
      super();
      // The card is reused when another comment is shown in it: the author follows the comment.
      effect(() => this.userId.set(this.comment().commentBody.author.userId));
   }
   public readonly highlights = input<string[] | null>(null);
   /** Someone is currently replying to this comment. */
   public readonly typing = input(false);
   public readonly replyCount = input(0);
   public readonly repliesCollapsed = input(false);
   public readonly repliesDisabled = input(false);
   public readonly repliesToggled = output();

   public readonly animatedImagesEnabled = this.store.selectSignal(SettingsState.getAnimatedImagesEnabled);
   private readonly disqusDereferer = this.store.selectSignal(GenericState.getDisqusDereferer);
   private readonly externalDereferer = this.store.selectSignal(GenericState.getExternalDereferer);

   public readonly blocking = computed(() => !!this.isUserBlocked());
   public readonly votesVisible = signal(false);
   public readonly swipeProgress = signal(0);
   public readonly swipeDirection = signal<'left' | 'right' | null>(null);
   /** Comments with a wall of line breaks start folded; the notice unfolds them. */
   public readonly tooManyLineBreaks = computed(() =>
      hasExcessiveLineBreaks(this.comment().commentBody.message.raw),
   );
   public readonly expanded = linkedSignal(() => !this.tooManyLineBreaks());
   private readonly theme = this.store.selectSignal(GenericState.getTheme);
   /** Used while the avatar yields no colours (not loaded, unreadable, blocked or deleted user). */
   private readonly primaryPalette = computed(() => {
      const theme = this.theme();
      let palette = primaryPaletteByTheme.get(theme);
      if (!palette) {
         palette = readPrimaryPalette();
         primaryPaletteByTheme.set(theme, palette);
      }
      return palette;
   });
   public readonly visualData = computed<VisualData>(() => {
      const palette = this.actions()?.palette() ?? this.primaryPalette();
      return { backgroundColor: palette.dark, foregroundColor: palette.light };
   });

   public readonly swipeConfig = {
      leftLabel: 'Disqus',
      rightLabel: 'Káderlap',
      onSwipeLeft: () => this.navigateToComment(),
      onSwipeRight: () => this.openCadreSheetDialog(),
   };



   public onSwipeProgress(event: { progress: number; direction: 'left' | 'right' | null }): void {
      this.swipeProgress.set(event.progress);
      this.swipeDirection.set(event.direction);
   }

   public toggleVotes(): void {
      this.votesVisible.update((value) => !value);
   }

   public navigateToComment(): void {
      const link = getDiscussionUrlWithCommentAnchor(this.comment());
      window.open(this.disqusDereferer() ? dereferLink(link) : link, '_blank');
   }

   public navigateToOriginalPage(): void {
      const link = this.comment().threadBody.link;
      window.open(this.externalDereferer() ? dereferLink(link) : link, '_blank');
   }

   public displayHeatmap(): void {
      this.modalWindowService.showModalWindow<HeatmapDialogComponent>(
         HeatmapDialogComponent,
         { userData: this.userStatus() },
         'lg',
         'Hőtérkép',
      );
   }

   public displayHistory(): void {
      this.modalWindowService.showModalWindow<LastByUserComponent>(
         LastByUserComponent,
         { userId: this.comment().commentBody.author.userId },
         'side',
         'Felhasználó legutóbbi kommentjei',
      );
   }

   public displayMedia(media: Media): void {
      const imageDialog = this.modalWindowService.showModalWindow<MediaModalViewComponent>(
         MediaModalViewComponent,
         {},
         'xl',
         'Média',
      );
      imageDialog.setMedia(media, this.comment().images);
   }

   public openImages(): void {
      const mediaContainer = this.modalWindowService.showModalWindow<MediaContainerComponent>(
         MediaContainerComponent,
         { displayedInDialog: true, userId: this.comment().commentBody.author.userId },
         'lg',
         'Képek',
      );
      mediaContainer.displayView();
   }

   public openCadreSheetDialog(): void {
      this.modalWindowService.showModalWindow<CadreSheetComponent>(
         CadreSheetComponent,
         { displayedInDialog: true, userId: this.comment().commentBody.author.userId },
         'side',
         'Káderlap',
      );
   }

   public speech(): void {
      if (speechSynthesis.speaking) {
         speechSynthesis.cancel();
      }

      const utterance = new SpeechSynthesisUtterance(
         commentToSpeech(
            this.comment(),
            this.userStatus(),
            this.store.selectSnapshot(SpeechState.getSpellAuthor),
            this.store.selectSnapshot(SpeechState.getSpellCommentTime),
         ),
      );
      const voiceUri = this.store.selectSnapshot(SpeechState.getVoice);
      if (voiceUri) {
         const selectedVoice = speechSynthesis.getVoices().find((voice) => voice.voiceURI === voiceUri);
         if (selectedVoice) {
            utterance.voice = selectedVoice;
         }
      }
      utterance.pitch = this.store.selectSnapshot(SpeechState.getPitch);
      utterance.rate = this.store.selectSnapshot(SpeechState.getRate);
      utterance.lang = 'hu-HU';
      speechSynthesis.speak(utterance);
   }
}
