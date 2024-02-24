import { Component, EventEmitter, Input, OnChanges, OnInit, Output, computed } from '@angular/core';
import { Router } from '@angular/router';
import { IComment, ILegacyMedia, IMedia, IWatchedForum } from '@app/interfaces';
import { WithUserStatus } from '@app/mixins/with-user-status';
import { LastByUserComponent } from '@components/last-by-user/last-by-user.component';
import { accordionAnimations } from '@constants/animations';
import {
   dereferLink,
   getDiscussionUrlFromComment,
   getDiscussionUrlWithCommentAnchor,
} from '@helpers/string.helper';
import { BackendService } from '@services/backend.service';
import { EssentialDataService } from '@services/data/essential-data.service';
import { ModalWindowService } from '@services/modal-window.service';
import { UserStatusService } from '@services/user-status.service';
import moment from 'moment';
import { map } from 'rxjs/operators';

import { UserFileComponent } from '../files/user-file/user-file.component';
import { HeatmapDialogComponent } from '../heatmap/heatmap-dialog/heatmap-dialog.component';
import { MediaContainerComponent } from '../media/media-container/media-container.component';
import { MediaModalViewComponent } from '../media/media-modal-view/media-modal-view.component';
import { IVisualData } from './../../interfaces';
import { ComponentChanges } from './../../utils/component-change';
import { Select, Store } from '@ngxs/store';
import { SpeechState } from '../../store/speech/speech.state';
import { commentToSpeech } from '../../utils/speech-safe-text';
import { Observable } from 'rxjs';
import { GenericState } from '../../store/generic/generic.state';
import { toSignal } from '@angular/core/rxjs-interop';

@Component({
   selector: 'regor-comment',
   templateUrl: './comment.component.html',
   styleUrls: ['./comment.component.scss'],
   animations: accordionAnimations(200),
})
export class CommentComponent extends WithUserStatus implements OnInit, OnChanges {
   // #region Properties (17)

   public avatarLoaded = false;
   @Output() public chevronAction = new EventEmitter();
   @Input() public comment: IComment;
   public commentMessage: string | null;
   public customNameDisplayed = true;
   @Input() public expanded = true;
   @Input() public highlights: Array<string> | null;
   public lineBreaks: number;
   @Input() public pasteCount = 0;
   @Input() public pasteMaster = false;
   @Input() public pasteMatch = false;
   @Input() public showActions = true;
   @Input() public showBtnChronology = true;
   @Input() public showBtnHistory = true;
   @Input() public showHeader = true;
   @Input() public similarity = 0;
   public watchedForum: IWatchedForum | null;

   @Select(GenericState.getDisqusDereferer)
   private disqusDereferer$!: Observable<boolean>;

   @Select(GenericState.getExternalDereferer)
   private externalDereferer$!: Observable<boolean>;

   public disqusDereferer = toSignal(this.disqusDereferer$);
   public externalDereferer = toSignal(this.externalDereferer$);

   // #endregion Properties (17)

   // #region Constructors (1)

   constructor(
      public readonly backendService: BackendService,
      private readonly essentialDataService: EssentialDataService,
      private readonly router: Router,
      private readonly modalWindowService: ModalWindowService,
      private readonly store: Store,
      userStatusHelperService: UserStatusService,
   ) {
      super(userStatusHelperService);
   }

   // #endregion Constructors (1)

   // #region Public Accessors (6)

   public disqusPageLink = computed(() => {
      const link = this.comment.threadBody.link;
      return this.disqusDereferer() ? dereferLink(link) : link;
   });

   public discussionUrl = computed(() => {
      const link = getDiscussionUrlFromComment(this.comment);
      return this.disqusDereferer() ? dereferLink(link) : link;
   });

   public discussionUrlWithAnchor = computed(() => {
      const link = getDiscussionUrlWithCommentAnchor(this.comment);
      return this.disqusDereferer() ? dereferLink(link) : link;
   });

   public originalPageUrl = computed(() => {
      const link = this.comment.threadBody.link;
      return this.externalDereferer() ? dereferLink(link) : link;
   });

   public get hasExcessiveLineBreaks() {
      return this.lineBreaks > 10;
   }

   public get timeAgo() {
      return moment(this.comment?.commentBody?.time).fromNow();
   }

   public get visualData(): IVisualData {
      return (
         this.watchedForum?.visualData ?? {
            foregroundColor: 'initial',
            backgroundColor: 'initial',
         }
      );
   }

   // #endregion Public Accessors (6)

   // #region Public Methods (13)

   public avatarLoad() {
      this.avatarLoaded = true;
   }

   public displayChronology() {
      this.router.navigate(['thread-view'], {
         queryParams: { threadId: this.comment.threadBody.threadId },
      });
   }

   public displayHeatmap() {
      this.modalWindowService.showModalWindow<HeatmapDialogComponent>(HeatmapDialogComponent, {
         userData: this.userStatus,
      });
   }

   public displayHistory() {
      this.modalWindowService.showModalWindow<LastByUserComponent>(
         LastByUserComponent,
         { userId: this.comment.commentBody.author.userId },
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
      imageDialog.setMedia(media, this.comment.images);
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
         commentToSpeech(this.comment, this.userStatus, spellCommenterName, spellCommentTime),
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

   public ngOnChanges(changes: ComponentChanges<CommentComponent>): void {
      if (changes.highlights) {
         this.formatHighlight();
      }
      if (changes.comment) {
         this.lineBreaks = changes.comment?.currentValue?.commentBody.message.raw.split(/\r\n|\r|\n/).length;
      }
   }

   public ngOnInit(): void {
      this.essentialDataService
         .getEssentialData()
         .pipe(map((x) => x.watchedForums.find((f) => f.disqusID === this.comment.forumId)))
         .subscribe((x) => {
            this.watchedForum = x;
            if (this.comment) {
               this.formatHighlight();
            }
         });
      this.userId = this.comment.commentBody.author.userId;
      if (this.hasExcessiveLineBreaks) {
         this.expanded = false;
      }
      super.ngOnInit();
   }

   public async openFiles(): Promise<any> {
      await this.router.navigate(['user-file', this.comment.commentBody.author.userId]);
   }

   public openImages(): void {
      const mediaContainer = this.modalWindowService.showModalWindow<MediaContainerComponent>(
         MediaContainerComponent,
         {
            displayedInDialog: true,
            userId: this.userStatus.userId,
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
            userId: this.comment.commentBody.author.userId,
         },
         'modal-lg full-dialog-solid',
      );
      userFiles.init();
   }

   // #endregion Public Methods (13)

   // #region Private Methods (1)

   // TODO: Ugly, refactor this
   private formatHighlight() {
      let highlightedMessage = this.comment.commentBody.message.formatted;
      const linkStyle = `style="color: ${this.visualData.foregroundColor}; font-weight: bold; text-decoration: underline"`;
      const linkRegexToReplace = new RegExp('<a ', 'gi');
      highlightedMessage = highlightedMessage.replace(linkRegexToReplace, '<a ' + linkStyle);

      if (this.highlights) {
         const highlightStyle = `style="background-color: ${this.visualData.foregroundColor}; color: ${this.visualData.backgroundColor}"`;
         for (const highlight of this.highlights) {
            if (highlight) {
               const regexToReplace = new RegExp(`${highlight}(?![^<]*?<\\/a>)`, 'gi');
               highlightedMessage = highlightedMessage.replace(
                  regexToReplace,
                  '<span class="highlight" ' + highlightStyle + '>$&</span>',
               );
            }
         }
      }
      if (this.comment.images) {
         for (const image of this.comment.images) {
            const regexToReplace = new RegExp(`<a(.*)${image.resolvedUrl}(.*)</a>`, 'gi');
            highlightedMessage = highlightedMessage.replace(regexToReplace, '');
         }
      }
      if (this.comment.unsavedMedia) {
         for (const media of this.comment.unsavedMedia) {
            if (this.isMediaSupported(media)) {
               const regexToReplace = new RegExp(`<a(.*)${media.resolvedUrl}(.*)</a>`, 'gi');
               highlightedMessage = highlightedMessage.replace(regexToReplace, '');
            }
         }
      }
      this.commentMessage = highlightedMessage;
   }

   // #endregion Private Methods (1)
}
