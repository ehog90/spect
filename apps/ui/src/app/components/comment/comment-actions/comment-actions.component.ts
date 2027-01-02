import { Component, input, output, computed, effect, inject, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { Comment } from '@app/types/comment.type';
import { WatchedForum } from '@app/types/forum.type';
import { ActionMenuItem, ActionMenuSection } from '@app/types/menu.type';
import { WithUserStatus } from '@app/mixins/with-user-status';
import { CommonModule } from '@angular/common';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { ActionMenuComponent } from '@components/common/action-menu/action-menu.component';
import { CommentUserBadgeComponent } from '@components/comment/comment-user-badge/comment-user-badge.component';
import { Store } from '@ngxs/store';
import { GenericState } from '@app/store/generic/generic.state';
import { CommentPlacesDialogComponent } from '@components/common/places-map/comment-places-dialog.component';
import { hasCommentPlaces } from '@helpers/comment-places.helper';
import { ModalWindowService } from '@services/modal-window.service';

@Component({
   selector: 'regor-comment-actions',
   templateUrl: './comment-actions.component.html',
   styleUrls: ['./comment-actions.component.scss'],
   imports: [ActionMenuComponent, CommonModule, FaIconComponent, CommentUserBadgeComponent],
   host: { '[class.compact]': 'compact()' },
})
export class CommentActionsComponent extends WithUserStatus {
   private readonly router = inject(Router);
   private readonly store = inject(Store);
   private readonly modalWindowService = inject(ModalWindowService);
   private readonly badge = viewChild(CommentUserBadgeComponent);

   public comment = input.required<Comment>();

   constructor() {
      super();
      // The card is reused when another comment is shown in it: the author follows the comment.
      effect(() => this.userId.set(this.comment().commentBody.author.userId));
   }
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
   public hasMenu = computed(() => !this.blocking());
   /** The comment names a place the geolocation step of the AI pipeline found on the map. */
   public hasPlaces = computed(() => !this.blocking() && hasCommentPlaces(this.comment()));
   public placeCount = computed(() => this.comment().geo?.places.filter((p) => p.geocoded).length ?? 0);

   public readonly menuSections = computed<ActionMenuSection[]>(() => {
      const comment: ActionMenuItem[] = [
         { label: 'Felolvasás', glyph: 'speech', run: () => this.speechRequested.emit() },
         { label: 'Disqus', glyph: 'disqus', run: () => this.disqusNavigate.emit() },
         { label: 'Eredeti', icon: 'globe', run: () => this.pageNavigate.emit() },
      ];
      const user: ActionMenuItem[] = [];
      const thread: ActionMenuItem[] = [{ label: 'Részletek', icon: 'chart-column', run: () => this.openThread() }];
      if (this.showActions()) {
         user.push(
            { label: 'Káderlap', icon: 'id-card', run: () => this.cadreSheetDialogRequested.emit() },
            { label: 'Képek', icon: 'images', run: () => this.imagesRequested.emit() },
            { label: 'Térkép', icon: 'map-location-dot', run: () => this.openUserPlaces() },
         );
         if (this.userStatus()) {
            user.push({ label: 'Hőtérkép', icon: 'chess-board', run: () => this.heatmapRequested.emit() });
         }
         if (this.showBtnHistory()) {
            user.push({ label: 'Kommentjei', icon: 'clock-rotate-left', run: () => this.historyRequested.emit() });
         }
         if (this.showBtnChronology()) {
            thread.push({ label: 'Idővonal', icon: 'comments', run: () => this.chronologyRequested.emit() });
         }
      }
      return [
         { title: 'Komment', items: comment },
         { title: 'Felhasználó', items: user },
         { title: 'Thread', items: thread },
      ].filter((section) => section.items.length > 0);
   });

   public disqusDereferer = this.store.selectSignal(GenericState.getDisqusDereferer);



   public openPlaces(): void {
      this.modalWindowService.showModalWindow(
         CommentPlacesDialogComponent,
         { comment: this.comment() },
         'lg',
         'Helyek a kommentben',
      );
   }

   /**
    * The places of the author's newest comments, the same map as on the cadre sheet. Imported lazily:
    * the places panel renders comments, which import this component.
    */
   private async openUserPlaces(): Promise<void> {
      const { CadreRecentPlacesComponent } = await import(
         '@components/cadre-sheets/recent-places/cadre-recent-places.component'
      );
      const author = this.comment().commentBody.author;
      const user = this.userStatus();
      const name = user?.customName || user?.lastKnownNames?.displayName || author.displayName || null;
      this.modalWindowService.showModalWindow(
         CadreRecentPlacesComponent,
         { userId: author.userId, userName: name },
         'lg',
         name ? `${name} helyei` : 'A felhasználó helyei',
      );
   }

   private openThread(): void {
      this.router.navigate(['/thread', this.comment().threadBody.threadId]);
   }
}
