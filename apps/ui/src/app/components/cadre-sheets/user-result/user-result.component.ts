import { Component, OnInit, computed, inject, input, viewChild } from '@angular/core';
import { AvatarImageDirective } from '@app/directives/avatar-image.directive';
import { WithUserStatus } from '@app/mixins/with-user-status';
import { UserNameWithId } from '@app/types/user.type';
import { CadreSheetComponent } from '@components/cadre-sheets/cadre-sheet/cadre-sheet.component';
import { ForumGlyphComponent } from '@components/forum-glyph/forum-glyph.component';
import { HeatmapDialogComponent } from '@components/heatmap/heatmap-dialog/heatmap-dialog.component';
import { MediaContainerComponent } from '@components/media/media-container/media-container.component';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { ModalWindowService } from '@services/modal-window.service';

/** User card for search results; tinted by the avatar's own colours (like the comment badge) once it has loaded. */
@Component({
   selector: 'regor-user-result',
   template: `
      <article
         class="ur-card"
         [class.ur-tinted]="palette()"
         [class.ur-alive]="userStatus()?.status === 'ALIVE'"
         [class.ur-deleted]="isUserDeleted()"
         [style.--ur-dark]="palette()?.dark"
         [style.--ur-light]="palette()?.light"
      >
         <div class="ur-main">
            <span class="ur-avatar" [class.ur-avatar-loaded]="avatarLoaded()" [class.ur-skel]="loading()">
               @if (isUserDeleted()) {
                  <fa-icon class="ur-avatar-deleted" icon="skull-crossbones" />
               } @else {
                  <fa-icon class="ur-avatar-placeholder" icon="user" />
                  <img class="ur-avatar-image" alt="" [regorAvatar]="userName()" />
               }
            </span>
            <div class="ur-texts">
               <button type="button" class="ur-name" (click)="openCadreSheetDialog()">
                  <span class="ur-name-text">{{ displayName() }}</span>
                  @if (isUserDeleted()) {
                     <fa-icon class="ur-name-icon" icon="skull-crossbones" />
                  }
                  @if (userStatus()?.label; as label) {
                     <fa-icon class="ur-name-icon" icon="tag" [title]="label" />
                  }
                  @if (userStatus()?.flagbot) {
                     <fa-icon class="ur-name-icon" icon="flag" />
                  }
               </button>
               <span class="ur-sub">{{ userName() ? '@' + userName() : '' }}</span>
               <div class="ur-meta">
                  @if (loading()) {
                     <span class="ur-skel ur-skel-meta"></span>
                  }
                  @if (isUserDeleted()) {
                     <span class="ur-deleted-badge"><fa-icon icon="skull-crossbones" /> Törölt</span>
                  }
                  @if (userStatus()?.lastSeen) {
                     <span class="ur-meta-count">{{ userForumActivity()?.mostCommonForums?.length ?? 0 }} fórum</span>
                     <span class="ur-forums">
                        @for (forum of userForumActivity()?.mostCommonForums; track forum) {
                           <regor-forum-glyph [forumId]="forum" />
                        }
                     </span>
                  }
               </div>
            </div>
            <div class="ur-actions">
               @if (showStatsButton()) {
                  <button
                     type="button"
                     class="ur-btn"
                     aria-label="Hőtérkép"
                     title="Hőtérkép"
                     (click)="displayHeatmap()"
                  >
                     <fa-icon icon="chess-board" />
                  </button>
               }
               <button type="button" class="ur-btn" aria-label="Képek" title="Képek" (click)="openImagesDialog()">
                  <fa-icon icon="images" />
               </button>
               <button
                  type="button"
                  class="ur-btn"
                  aria-label="Káderlap"
                  title="Káderlap"
                  (click)="openCadreSheetDialog()"
               >
                  <fa-icon icon="id-card" />
               </button>
            </div>
         </div>
         @if (extraContent()) {
            <div class="ur-extra">
               <ng-content />
            </div>
         }
      </article>
   `,
   styleUrl: './user-result.component.scss',
   imports: [AvatarImageDirective, FaIconComponent, ForumGlyphComponent],
   host: { '[class.tile]': "variant() === 'tile'" },
})
export class UserResultComponent extends WithUserStatus implements OnInit {
   private readonly modalWindowService = inject(ModalWindowService);
   private readonly avatar = viewChild(AvatarImageDirective);

   public readonly allowRefresh = input(false);
   public readonly extraContent = input(false);
   public readonly hideProps = input(false);
   public readonly showStatsButton = input(true);
   public readonly user = input<UserNameWithId>();
   /** `row` is the compact list entry; `tile` is the taller card for grids. */
   public readonly variant = input<'row' | 'tile'>('row');

   protected readonly displayName = computed(
      () =>
         this.userStatus()?.customName ||
         this.userStatus()?.lastKnownNames?.displayName ||
         this.user()?.customName ||
         this.user()?.displayName,
   );
   protected readonly loading = computed(() => this.fetchedUserStatus() === null);
   protected readonly userName = computed(
      () => this.userStatus()?.lastKnownNames?.userName ?? this.user()?.userName,
   );
   protected readonly avatarLoaded = computed(() => this.avatar()?.loaded() ?? false);
   protected readonly palette = computed(() =>
      !this.isUserDeleted() && this.avatarLoaded() ? (this.avatar()?.palette() ?? null) : null,
   );

   public override ngOnInit() {
      this.fetchUserForumActivity.set(true);
      const userId = this.user()?.userId;
      if (userId) {
         this.userId.set(userId);
      }
      super.ngOnInit();
   }

   public displayHeatmap() {
      this.modalWindowService.showModalWindow<HeatmapDialogComponent>(
         HeatmapDialogComponent,
         { userData: this.userStatus() },
         'lg',
         'Hőtérkép',
      );
   }

   public openImagesDialog() {
      const mediaContainer = this.modalWindowService.showModalWindow<MediaContainerComponent>(
         MediaContainerComponent,
         { displayedInDialog: true, userId: this.userId() },
         'lg',
         'Képek',
      );
      mediaContainer.displayView();
   }

   public openCadreSheetDialog() {
      this.modalWindowService.showModalWindow<CadreSheetComponent>(
         CadreSheetComponent,
         { displayedInDialog: true, userId: this.userId() },
         'side',
         'Felhasználó',
      );
   }
}
