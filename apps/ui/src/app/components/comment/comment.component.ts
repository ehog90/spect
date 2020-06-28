import { Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output } from '@angular/core';
import { Router } from '@angular/router';
import { IComment, ILegacyMedia, IMedia, IWatchedForum } from '@app/interfaces';
import { WithUserStatus } from '@app/mixins/with-user-status';
import { CommentVoteViewComponent } from '@components/comment-vote-view/comment-vote-view.component';
import { LastByUserComponent } from '@components/last-by-user/last-by-user.component';
import { accordionAnimations } from '@constants/animations';
import { dereferLink, getDiscussionUrlFromComment, getDiscussionUrlWithCommentAnchor } from '@helpers/string.helper';
import { BackendService } from '@services/backend.service';
import { EssentialDataService } from '@services/data/essential-data.service';
import { GlyphService } from '@services/glyph.service';
import { ModalWindowService } from '@services/modal-window.service';
import { UserStatusService } from '@services/user-status.service';
import { map } from 'rxjs/operators';
import { Mixin } from 'ts-mixer';

import { UserFileComponent } from '../files/user-file/user-file.component';
import { HeatmapDialogComponent } from '../heatmap/heatmap-dialog/heatmap-dialog.component';
import { MediaContainerComponent } from '../media/media-container/media-container.component';
import { MediaModalViewComponent } from '../media/media-modal-view/media-modal-view.component';
import { IVisualData } from './../../interfaces';

@Component({
   selector: 'regor-comment',
   templateUrl: './comment.component.html',
   styleUrls: ['./comment.component.scss'],
   animations: accordionAnimations(200),
})
export class CommentComponent extends Mixin(WithUserStatus) implements OnInit, OnDestroy, OnChanges {
   // #region Properties (15)

   @Output() public chevronAction = new EventEmitter();
   @Input() public comment: IComment;
   public commentMessage: string | null;
   public customNameDisplayed = true;
   @Input() public expanded = true;
   @Input() public highlights: Array<string> | null;
   @Input() public pasteCount = 0;
   @Input() public pasteMaster = false;
   @Input() public pasteMatch = false;
   @Input() public showActions = true;
   @Input() public showBtnChronology = true;
   @Input() public showBtnHistory = true;
   @Input() public showHeader = true;
   @Input() public similarity = 0;
   public watchedForum: IWatchedForum | null;

   // #endregion Properties (15)

   // #region Constructors (1)

   constructor(
      public backendService: BackendService,
      private essentialDataService: EssentialDataService,
      private router: Router,
      public glyphService: GlyphService,
      userStatusHelperService: UserStatusService,
      private modalWindowService: ModalWindowService
   ) {
      super(userStatusHelperService);
   }

   // #endregion Constructors (1)

   // #region Public Accessors (3)

   public get dereferedPageLink() {
      return dereferLink(this.comment.threadBody.link);
   }

   public get discussionUrl(): string {
      return getDiscussionUrlFromComment(this.comment);
   }

   public get discussionUrlWithAnchor(): string {
      return getDiscussionUrlWithCommentAnchor(this.comment);
   }

   public get visualData(): IVisualData {
      return this.watchedForum?.visualData ?? { foregroundColor: 'initial', backgroundColor: 'initial' };
   }

   // #endregion Public Accessors (3)

   // #region Public Methods (12)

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
         'Felhasználó legutóbbi kommentjei'
      );
   }

   public navigateToComment(anchor: boolean = true) {
      window.open(anchor ? this.discussionUrlWithAnchor : this.discussionUrl, '_blank');
   }

   public displayMedia(media: IMedia) {
      const imageDialog = this.modalWindowService.showModalWindow<MediaModalViewComponent>(
         MediaModalViewComponent,
         {},
         'modal-lg full-dialog-opaque'
      );
      imageDialog.setMedia(media, this.comment.images);
   }

   public isMediaSupported(media: ILegacyMedia): boolean {
      return media.disqusMediaType === '1' || media.disqusMediaType === '2' || media.disqusMediaType === '3';
   }

   public ngOnChanges(changes: import('@angular/core').SimpleChanges): void {
      if (changes.highlights) {
         this.formatHighlight();
      }
   }

   public ngOnDestroy(): void {
      super.ngOnDestroy();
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
         'modal-lg full-dialog-solid'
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
         'modal-lg full-dialog-solid'
      );
      userFiles.init();
   }

   public openVotesDialog() {
      const userFiles = this.modalWindowService.showModalWindow<CommentVoteViewComponent>(
         CommentVoteViewComponent,
         {
            commentDisqusId: this.comment.commentBody.disqusId,
         },
         'modal-lg full-dialog',
         'Reakciók'
      );
   }

   // #endregion Public Methods (12)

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
                  '<span class="highlight" ' + highlightStyle + '>$&</span>'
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
