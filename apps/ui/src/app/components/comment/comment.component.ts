import {
   ChangeDetectionStrategy,
   Component,
   OnInit,
   computed,
   input,
   model,
   output,
   signal,
   inject,
} from '@angular/core';
import { Router } from '@angular/router';
import { IComment, ILegacyMedia, IMedia, IWatchedForum } from '@app/interfaces';
import { WithUserStatus } from '@app/mixins/with-user-status';
import { LastByUserComponent } from '@components/last-by-user/last-by-user.component';
import {
   dereferLink,
   getDiscussionUrlFromComment,
   getDiscussionUrlWithCommentAnchor,
} from '@helpers/string.helper';
import { BackendService } from '@services/backend.service';
import { EssentialDataService } from '@services/data/essential-data.service';
import { ModalWindowService } from '@services/modal-window.service';
import { map } from 'rxjs/operators';

import { UserFileComponent } from '../files/user-file/user-file.component';
import { HeatmapDialogComponent } from '../heatmap/heatmap-dialog/heatmap-dialog.component';
import { MediaContainerComponent } from '../media/media-container/media-container.component';
import { MediaModalViewComponent } from '../media/media-modal-view/media-modal-view.component';
import { Store } from '@ngxs/store';
import { SpeechState } from '../../store/speech/speech.state';
import { commentToSpeech } from '../../utils/speech-safe-text';
import { GenericState } from '../../store/generic/generic.state';
import { SettingsState } from '../../store/settings/settings.state';
import { MediaDataService } from '@services/data/media-data.service';
import { ForumColoringDirective } from '../../directives/forum-coloring.directive';
import { ForumGlyphComponent } from '../forum-glyph/forum-glyph.component';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { NgStyle, DatePipe, CommonModule } from '@angular/common';
import { ProfilePictureDirective } from '../../directives/profile-picture.directive';
import { RoundedButtonComponent } from '../rounded-button/rounded-button.component';
import { VoteGlyphComponent } from '../vote-glyph/vote-glyph.component';
import { SvgGlyphComponent } from '../svg-glyph/svg-glyph.component';
import { SpeechIconComponent } from '../icons/speech-icon/speech-icon.component';
import { DisqusIconComponent } from '../icons/disqus-icon/disqus-icon.component';
import { PopoverModule } from 'ngx-bootstrap/popover';
import { AppsMoreIconComponent } from '../icons/apps-more-icon/apps-more-icon.component';
import { SafeHtmlPipe } from '@pipes/safe-html.pipe';
import { TextLimitPipe } from '@pipes/text-limit.pipe';
import { FormatToNowPipe } from '../../pipes/format-to-now.pipe';
import { UserAvatarComponent } from '../user-avatar/user-avatar.component';
import { StillImageComponent } from '../still-image/still-image.component';
import { accordionAnimations } from '@constants/animations';

function escapeRegExp(value: string): string {
   return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

@Component({
   selector: 'regor-comment',
   templateUrl: './comment.component.html',
   styleUrls: ['./comment.component.scss'],
   imports: [
      ForumColoringDirective,
      ForumGlyphComponent,
      FaIconComponent,
      NgStyle,
      ProfilePictureDirective,
      RoundedButtonComponent,
      VoteGlyphComponent,
      SvgGlyphComponent,
      SpeechIconComponent,
      DisqusIconComponent,
      PopoverModule,
      AppsMoreIconComponent,
      DatePipe,
      SafeHtmlPipe,
      TextLimitPipe,
      FormatToNowPipe,
      UserAvatarComponent,
      CommonModule,
      StillImageComponent,
   ],
   changeDetection: ChangeDetectionStrategy.OnPush,
   animations: accordionAnimations(200),
})
export class CommentComponent extends WithUserStatus implements OnInit {
   readonly backendService = inject(BackendService);
   readonly mediaDataService = inject(MediaDataService);
   private readonly essentialDataService = inject(EssentialDataService);
   private readonly router = inject(Router);
   private readonly modalWindowService = inject(ModalWindowService);
   private readonly store = inject(Store);

   // #region Properties (23)
   public overrideBlocking = input(false);
   public avatarLoaded = signal(false);
   public chevronAction = output();
   public comment = input.required<IComment>();
   public customNameDisplayed = signal(true);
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

   public expanded = model(true);
   public votesVisible = signal(false);
   public animatedImagesEnabled = this.store.selectSignal(SettingsState.getAnimatedImagesEnabled);
   public externalDereferer = this.store.selectSignal(GenericState.getExternalDereferer);
   // TODO: Ugly, refactor this
   public formattedCommentMessage = computed(() => {
      let highlightedMessage = this.comment().commentBody.message.formatted;
      const linkStyle = `style="color: ${this.visualData().foregroundColor}; font-weight: bold; text-decoration: underline"`;
      const linkRegexToReplace = new RegExp('<a ', 'gi');
      highlightedMessage = highlightedMessage.replace(linkRegexToReplace, '<a ' + linkStyle);

      if (this.highlights()) {
         const highlightStyle = `style="background-color: ${this.visualData().foregroundColor}; color: ${this.visualData().backgroundColor}"`;
         for (const highlight of this.highlights()) {
            if (highlight) {
               const regexToReplace = new RegExp(`${escapeRegExp(highlight)}(?![^<]*?<\\/a>)`, 'gi');
               highlightedMessage = highlightedMessage.replace(
                  regexToReplace,
                  '<span class="highlight" ' + highlightStyle + '>$&</span>',
               );
            }
         }
      }
      const mediaUrls = [
         ...(this.comment().images ?? []).map((image) => image.resolvedUrl),
         ...(this.comment().unsavedMedia ?? [])
            .filter((media) => this.isMediaSupported(media))
            .map((media) => media.resolvedUrl),
      ];
      if (mediaUrls.length > 0) {
         highlightedMessage = highlightedMessage.replace(/<a\b[^>]*>[\s\S]*?<\/a>/gi, (anchor) =>
            mediaUrls.some((url) => url && anchor.includes(url)) ? '' : anchor,
         );
      }
      return highlightedMessage;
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
   public avatarStyles = computed(() => {
      if (!this.visualData()) {
         return null;
      }
      return {
         border: `.18em solid ${this.visualData().foregroundColor}`,
      };
   });

   public watchedForum = signal<IWatchedForum | null>(null);

   /** Inserted by Angular inject() migration for backwards compatibility */

   // #endregion Properties (23)

   // #region Constructors (1)

   // #endregion Constructors (1)

   // #region Public Methods (17)

   public avatarLoad() {
      this.avatarLoaded.set(true);
   }

   public displayChronology() {
      this.router.navigate(['thread-view'], {
         queryParams: { threadId: this.comment().threadBody.threadId },
      });
   }

   public displayHeatmap() {
      this.modalWindowService.showModalWindow<HeatmapDialogComponent>(HeatmapDialogComponent, {
         userData: this.userStatus(),
      });
   }

   public displayHistory() {
      this.modalWindowService.showModalWindow<LastByUserComponent>(
         LastByUserComponent,
         { userId: this.comment().commentBody.author.userId },
         'modal-lg full-dialog-solid',
         'Felhasználó legutóbbi kommentjei',
      );
   }

   public displayMedia(media: IMedia) {
      const imageDialog = this.modalWindowService.showModalWindow<MediaModalViewComponent>(
         MediaModalViewComponent,
         {},
         'modal-lg full-dialog-opaque',
      );
      imageDialog.setMedia(media, this.comment().images);
   }

   public getSavedImageUrl(image: IMedia): string {
      return this.mediaDataService.getSavedMediaSrc(image, true);
   }

   public isMediaSupported(media: ILegacyMedia): boolean {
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

   public async openFiles() {
      await this.router.navigate(['user-file', this.comment().commentBody.author.userId]);
   }

   public openImages(): void {
      const mediaContainer = this.modalWindowService.showModalWindow<MediaContainerComponent>(
         MediaContainerComponent,
         {
            displayedInDialog: true,
            userId: this.fetchedUserStatus().userId,
         },
         'modal-lg full-dialog-solid',
      );
      mediaContainer.displayView();
   }

   public openUserFileDialog() {
      const userFiles = this.modalWindowService.showModalWindow<UserFileComponent>(
         UserFileComponent,
         {
            displayedInDialog: true,
            userId: this.comment().commentBody.author.userId,
         },
         'modal-lg full-dialog-solid',
      );
      userFiles.init();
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

   public toggleCustomNameDisplayed() {
      this.customNameDisplayed.update((v) => !v);
   }

   public toggleExpanded() {
      this.expanded.update((v) => !v);
   }

   public toggleVotes() {
      this.votesVisible.update((value) => !value);
   }

   // #endregion Public Methods (17)
}
