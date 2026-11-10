import { Component, OnInit, OnDestroy, computed, input, model, output, signal, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Comment } from '@app/types/comment.type';
import { WatchedForum } from '@app/types/forum.type';
import { LegacyMedia, Media, MediaLinkSource } from '@app/types/media.type';
import { WithUserStatus } from '@app/mixins/with-user-status';
import {
   dereferLink,
   getDiscussionUrlFromComment,
   getDiscussionUrlWithCommentAnchor,
} from '@helpers/string.helper';
import { transformLinksInHtml } from '@helpers/link-badge.helper';
import { removeMediaUrlsFromHtml } from '@helpers/media-link.helper';
import { BackendService } from '@services/backend.service';
import { EssentialDataService } from '@services/data/essential-data.service';
import { ModalWindowService } from '@services/modal-window.service';
import { map } from 'rxjs/operators';

import { HeatmapDialogComponent } from '../heatmap/heatmap-dialog/heatmap-dialog.component';
import { Store } from '@ngxs/store';
import { SpeechState } from '../../store/speech/speech.state';
import { commentToSpeech } from '../../utils/speech-safe-text';
import { GenericState } from '../../store/generic/generic.state';
import { SettingsState } from '../../store/settings/settings.state';
import { MediaDataService } from '@services/data/media-data.service';
import { ForumColoringDirective } from '../../directives/forum-coloring.directive';
import { ForumGlyphComponent } from '../forum-glyph/forum-glyph.component';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { CommonModule } from '@angular/common';
import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { ConnectedPosition } from '@angular/cdk/overlay';
import { SvgGlyphComponent } from '../svg-glyph/svg-glyph.component';
import { SpeechIconComponent } from '../icons/speech-icon/speech-icon.component';
import { DisqusIconComponent } from '../icons/disqus-icon/disqus-icon.component';
import { SafeHtmlPipe } from '@pipes/safe-html.pipe';

import { CommentVotesComponent } from './comment-votes/comment-votes.component';
import { CommentUserBadgeComponent } from './comment-user-badge/comment-user-badge.component';
import { CommentHeaderComponent } from './comment-header/comment-header.component';
import { CommentBodyComponent } from './comment-body/comment-body.component';
import { CommentActionsComponent } from './comment-actions/comment-actions.component';
import { StillImageComponent } from '../still-image/still-image.component';
import { SwipeableDirective } from '@app/directives/swipeable.directive';
import { SwipeOverlayComponent } from '../common/swipe-overlay/swipe-overlay.component';

function escapeRegExp(value: string): string {
   return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Same fallbacks as the comment card, for forums without their own colours. */
const DEFAULT_MENU_BG = '#1c1f27';
const DEFAULT_MENU_FG = '#ffffff';

// The trigger sits at the badge's trailing edge, so the menu aligns to its end first.
const MENU_POSITIONS: ConnectedPosition[] = [
   { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 6 },
   { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -6 },
   { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 6 },
   { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -6 },
];

@Component({
   selector: 'regor-comment',
   templateUrl: './comment.component.html',
   styleUrls: ['./comment.component.scss'],
   imports: [
      ForumColoringDirective,
      FaIconComponent,
      CommentHeaderComponent,
      CommentBodyComponent,
      CommentActionsComponent,
      CommonModule,
      SwipeableDirective,
      SwipeOverlayComponent,
      SvgGlyphComponent,
      DisqusIconComponent,
   ],
})
export class CommentComponent extends WithUserStatus implements OnInit, OnDestroy {
   readonly backendService = inject(BackendService);
   readonly mediaDataService = inject(MediaDataService);
   private readonly essentialDataService = inject(EssentialDataService);
   private readonly router = inject(Router);
   private readonly modalWindowService = inject(ModalWindowService);
   private readonly store = inject(Store);

   // #region Properties (23)
   public overrideBlocking = input(false);
   public chevronAction = output();
   public comment = input.required<Comment>();
   public discussionUrl = computed(() => {
      const link = getDiscussionUrlFromComment(this.comment());
      return this.disqusDereferer() ? dereferLink(link) : link;
   });
   public blocking = computed(() => this.isUserBlocked() && !this.overrideBlocking());
   public discussionUrlWithAnchor = computed(() => {
      const link = getDiscussionUrlWithCommentAnchor(this.comment());
      return this.disqusDereferer() ? dereferLink(link) : link;
   });
   public disqusDereferer = this.store.selectSignal(GenericState.getDisqusDereferer);
   public disqusPageLink = computed(() => {
      const link = this.comment().threadBody.link;
      return this.disqusDereferer() ? dereferLink(link) : link;
   });
   public votesData = computed(() => this.comment().votesData);
   public upvotes = computed(() => this.comment().votesData.upvotes.length);
   public hasUpvotes = computed(() => this.comment().votesData.upvotes.length > 0);
   public downvotes = computed(() => this.comment().votesData.downvotes.length);
   public hasDownvotes = computed(() => this.comment().votesData.downvotes.length > 0);
   /** Blocked users only get the votes entry; with no votes either, there is nothing to show. */
   public hasMenu = computed(() => !this.blocking() || this.hasUpvotes() || this.hasDownvotes());
   public readonly menuPositions = MENU_POSITIONS;
   public menuColors = computed(() => {
      const { backgroundColor, foregroundColor } = this.visualData();
      return {
         bg: backgroundColor && backgroundColor !== 'initial' ? backgroundColor : DEFAULT_MENU_BG,
         fg: foregroundColor && foregroundColor !== 'initial' ? foregroundColor : DEFAULT_MENU_FG,
      };
   });

   public expanded = model(true);
   public votesVisible = signal(false);
   public animatedImagesEnabled = this.store.selectSignal(SettingsState.getAnimatedImagesEnabled);
   public externalDereferer = this.store.selectSignal(GenericState.getExternalDereferer);
   public swipeProgress = signal(0);
   public swipeDirection = signal<'left' | 'right' | null>(null);
   // TODO: Ugly, refactor this
   public formattedCommentMessage = computed(() => {
      const mediaSources: MediaLinkSource[] = [
         ...(this.comment().images ?? []).map((image) => ({ url: image.resolvedUrl, name: image.name })),
         ...(this.comment().unsavedMedia ?? [])
            .filter((media) => this.isMediaSupported(media))
            .map((media) => ({ url: media.resolvedUrl, thumbnailUrl: media.thumbnailUrl })),
      ];
      let highlightedMessage = removeMediaUrlsFromHtml(this.comment().commentBody.message.formatted, mediaSources);
      const linkStyle = `style="color: ${this.visualData().foregroundColor}; font-weight: bold; text-decoration: underline"`;
      const linkRegexToReplace = new RegExp('<a ', 'gi');
      highlightedMessage = highlightedMessage.replace(linkRegexToReplace, '<a ' + linkStyle);

      if (this.highlights()) {
         const highlightStyle = `style="background-color: ${this.visualData().foregroundColor}; color: ${this.visualData().backgroundColor}"`;
         for (const highlight of this.highlights()) {
            if (highlight) {
               const regexToReplace = new RegExp(`${escapeRegExp(highlight)}(?![^<]*?<\\/a>)(?![^<>]*>)`, 'gi');
               highlightedMessage = highlightedMessage.replace(
                  regexToReplace,
                  '<span class="highlight" ' + highlightStyle + '>$&</span>',
               );
            }
         }
      }
      return transformLinksInHtml(highlightedMessage);
   });
   public forumBackground = computed(() => {
      return this.visualData().backgroundColor;
   });
   public forumForeground = computed(() => {
      return this.visualData().foregroundColor;
   });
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
   public highlights = input<string[] | null>(null);
   public lineBreaks = computed(() => this.comment().commentBody.message.raw.split(/\r\n|\r|\n/).length);
   public originalPageUrl = computed(() => {
      const link = this.comment().threadBody.link;
      return this.externalDereferer() ? dereferLink(link) : link;
   });
   public showActions = input(true);
   public showBtnChronology = input(true);
   public showBtnHistory = input(true);
   public showHeader = input(true);
   public visualData = computed(() => {
      return (
         this.watchedForum()?.visualData ?? {
            foregroundColor: 'initial',
            backgroundColor: 'initial',
         }
      );
   });

   public watchedForum = signal<WatchedForum | null>(null);

   // #endregion Properties (23)

   // #region Constructors (1)

   // #endregion Constructors (1)

   // #region Public Methods (15)

   public displayChronology() {
      this.router.navigate(['thread-view'], {
         queryParams: { threadId: this.comment().threadBody.threadId },
      });
   }

   public displayHeatmap() {
      this.modalWindowService.showModalWindow<HeatmapDialogComponent>(
         HeatmapDialogComponent,
         { userData: this.userStatus() },
         'lg',
         'Hőtérkép',
      );
   }

   public async displayHistory() {
      // Loaded on demand: LastByUserComponent renders CommentComponent, so a static import here is circular (NG0919).
      const { LastByUserComponent } = await import('@components/last-by-user/last-by-user.component');
      this.modalWindowService.showModalWindow(
         LastByUserComponent,
         { userId: this.comment().commentBody.author.userId },
         'side',
         'Felhasználó legutóbbi kommentjei',
      );
   }

   public async displayMedia(media: Media) {
      // Loaded on demand to avoid a circular import with CommentComponent (NG0919).
      const { MediaModalViewComponent } = await import('@components/media/media-modal-view/media-modal-view.component');
      const imageDialog = this.modalWindowService.showModalWindow(
         MediaModalViewComponent,
         {},
         'lg',
         'Média',
      );
      imageDialog.setMedia(media, this.comment().images);
   }

   public getSavedImageUrl(image: Media): string {
      return this.mediaDataService.getSavedMediaSrc(image, true);
   }

   public isMediaSupported(media: LegacyMedia): boolean {
      return media.disqusMediaType === '1' || media.disqusMediaType === '2' || media.disqusMediaType === '3';
   }

   public navigateToComment(anchor = true) {
      window.open(anchor ? this.discussionUrlWithAnchor() : this.discussionUrl(), '_blank');
   }

   public navigateToOriginalPage() {
      window.open(this.originalPageUrl(), '_blank');
   }

   public ngOnInit(): void {
      this.essentialDataService
         .getEssentialData()
         .pipe(map((x) => x.watchedForums.find((f) => f.disqusID === this.comment().forumId)))
         .subscribe((x) => {
            this.watchedForum.set(x);
         });
      this.userId.set(this.comment().commentBody.author.userId);
      if (this.hasExcessiveLineBreaks()) {
         this.expanded.set(false);
      }
      super.ngOnInit();
   }

   public ngOnDestroy(): void {
      // Cleanup handled by SwipeableDirective
   }

   public async openCadreSheet() {
      await this.router.navigate(['cadre-sheet',  this.comment().commentBody.author.userId]);
   }

   public async openImages(): Promise<void> {
      const { MediaContainerComponent } = await import('@components/media/media-container/media-container.component');
      const mediaContainer = this.modalWindowService.showModalWindow(
         MediaContainerComponent,
         {
            displayedInDialog: true,
            userId: this.fetchedUserStatus().userId,
         },
         'lg',
         'Képek',
      );
      mediaContainer.displayView();
   }

   public async openCadreSheetDialog() {
      const { CadreSheetComponent } = await import('@components/cadre-sheets/cadre-sheet/cadre-sheet.component');
      this.modalWindowService.showModalWindow(
         CadreSheetComponent,
         {
            displayedInDialog: true,
            userId: this.comment().commentBody.author.userId,
         },
         'side',
         'Felhasználó',
      );
   }

   public speech() {
      if (speechSynthesis.speaking) {
         speechSynthesis.cancel();
      }

      const pitch = this.store.selectSnapshot(SpeechState.getPitch);
      const rate = this.store.selectSnapshot(SpeechState.getRate);
      const voice = this.store.selectSnapshot(SpeechState.getVoice);
      const spellCommentTime = this.store.selectSnapshot(SpeechState.getSpellCommentTime);
      const spellCommenterName = this.store.selectSnapshot(SpeechState.getSpellAuthor);
      const utterance = new SpeechSynthesisUtterance(
         commentToSpeech(this.comment(), this.userStatus(), spellCommenterName, spellCommentTime),
      );

      if (voice) {
         const voices = speechSynthesis.getVoices();
         const selectedVoice = voices.find((v) => v.voiceURI === voice);
         if (selectedVoice) {
            utterance.voice = selectedVoice;
         }
      }
      utterance.pitch = pitch;
      utterance.rate = rate;
      utterance.lang = 'hu-HU';
      speechSynthesis.speak(utterance);
   }

   public toggleExpanded() {
      this.expanded.update((v) => !v);
   }

   public toggleVotes() {
      this.votesVisible.update((value) => !value);
   }

   private resetSwipeState(): void {
      setTimeout(() => {
         this.swipeProgress.set(0);
         this.swipeDirection.set(null);
      }, 300);
   }

   public onSwipeProgress(event: { progress: number; direction: 'left' | 'right' | null }): void {
      this.swipeProgress.set(event.progress);
      this.swipeDirection.set(event.direction);
   }

   // #endregion Public Methods (15)
}
