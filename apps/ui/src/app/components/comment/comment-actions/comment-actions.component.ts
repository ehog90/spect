import { Component, input, output, computed, inject, viewChild } from '@angular/core';
import { Comment } from '@app/types/comment.type';
import { WatchedForum } from '@app/types/forum.type';
import { WithUserStatus } from '@app/mixins/with-user-status';
import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { ConnectedPosition } from '@angular/cdk/overlay';
import { CommonModule } from '@angular/common';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { SvgGlyphComponent } from '@components/svg-glyph/svg-glyph.component';
import { SpeechIconComponent } from '@components/icons/speech-icon/speech-icon.component';
import { DisqusIconComponent } from '@components/icons/disqus-icon/disqus-icon.component';
import { CommentVotesComponent } from '@components/comment/comment-votes/comment-votes.component';
import { CommentUserBadgeComponent } from '@components/comment/comment-user-badge/comment-user-badge.component';
import { Store } from '@ngxs/store';
import { GenericState } from '@app/store/generic/generic.state';

const DEFAULT_MENU_BG = '#1c1f27';
const DEFAULT_MENU_FG = '#ffffff';

const MENU_POSITIONS: ConnectedPosition[] = [
   { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 6 },
   { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -6 },
   { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 6 },
   { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -6 },
];

@Component({
   selector: 'regor-comment-actions',
   templateUrl: './comment-actions.component.html',
   styleUrls: ['./comment-actions.component.scss'],
   imports: [
      CdkMenu,
      CdkMenuItem,
      CdkMenuTrigger,
      CommonModule,
      FaIconComponent,
      SvgGlyphComponent,
      SpeechIconComponent,
      DisqusIconComponent,
      CommentVotesComponent,
      CommentUserBadgeComponent,
   ],
   host: { '[class.compact]': 'compact()' },
})
export class CommentActionsComponent extends WithUserStatus {
   private readonly store = inject(Store);
   private readonly badge = viewChild(CommentUserBadgeComponent);

   public comment = input.required<Comment>();
   public compact = input(false);
   /** The commenter's avatar palette, once the badge has read it. */
   public palette = computed(() => this.badge()?.palette() ?? null);
   public blocking = input(false);
   public votesVisible = input(false);
   public forumForeground = input('');
   public visualData = input<any>(null);
   public showActions = input(true);
   public showBtnChronology = input(true);
   public showBtnHistory = input(true);

   public votesToggled = output();
   public speechRequested = output();
   public disqusNavigate = output();
   public pageNavigate = output();
   public cadreSheetDialogRequested = output();
   public imagesRequested = output();
   public heatmapRequested = output();
   public chronologyRequested = output();
   public historyRequested = output();

   public votesData = computed(() => this.comment().votesData);
   public upvotes = computed(() => this.comment().votesData.upvotes.length);
   public downvotes = computed(() => this.comment().votesData.downvotes.length);
   public hasUpvotes = computed(() => this.upvotes() > 0);
   public hasDownvotes = computed(() => this.downvotes() > 0);
   public hasMenu = computed(() => !this.blocking() || this.hasUpvotes() || this.hasDownvotes());

   public readonly menuPositions = MENU_POSITIONS;

   public menuColors = computed(() => {
      const vd = this.visualData();
      if (!vd) return { bg: DEFAULT_MENU_BG, fg: DEFAULT_MENU_FG };
      const { backgroundColor, foregroundColor } = vd;
      return {
         bg: backgroundColor && backgroundColor !== 'initial' ? backgroundColor : DEFAULT_MENU_BG,
         fg: foregroundColor && foregroundColor !== 'initial' ? foregroundColor : DEFAULT_MENU_FG,
      };
   });

   public disqusDereferer = this.store.selectSignal(GenericState.getDisqusDereferer);

   public override ngOnInit(): void {
      this.userId.set(this.comment().commentBody.author.userId);
      super.ngOnInit();
   }
}
