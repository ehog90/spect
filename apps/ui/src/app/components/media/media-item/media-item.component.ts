import { ChangeDetectionStrategy, Component, computed, inject, input, model, output } from '@angular/core';
import { IMedia } from '@app/interfaces';
import { BackendService } from '@services/backend.service';
import { MediaDataService } from '@services/data/media-data.service';
import { Store } from '@ngxs/store';
import { SettingsState } from '@app/store/settings/settings.state';
import { NgStyle } from '@angular/common';
import { ForumGlyphComponent } from '../../forum-glyph/forum-glyph.component';
import { StillImageComponent } from '../../still-image/still-image.component';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { RouterLink } from '@angular/router';
import { ProfilePictureDirective } from '../../../directives/profile-picture.directive';
import { SizePipe } from '@pipes/size.pipe';
import { ShortAgoPipe } from '@pipes/short-ago.pipe';

@Component({
   selector: 'regor-media-item',
   template: `
      <div
         class="tile"
         [class.tile-minimal]="hideDetails()"
         [class.tile-selectable]="selectable()"
         [class.tile-selected]="selected()"
         (click)="selectable() ? toggleSelection() : displayAction.emit(savedMedia())"
      >
         @if (displayedAsStill()) {
            <regor-still-image class="tile-bg still-cover" [src]="savedMediaUrl()" />
         } @else {
            <div class="tile-bg" [ngStyle]="savedMediaSource()"></div>
         }
         <div class="tile-scrim"></div>

         @if (!hideDetails() && !selectable() && detailLevel() === 'compact') {
            @if (savedMedia().isAnimated) {
               <div class="tile-row tile-top tile-top-end">
                  <span class="tile-chip"><fa-icon [icon]="['fas', 'running']" /></span>
               </div>
            }
            @if (savedMedia().commentsCount > 1) {
               <div class="tile-row tile-bottom">
                  <span class="tile-chip">{{ savedMedia().commentsCount }}x</span>
               </div>
            }
         }

         @if (!hideDetails() && !selectable() && detailLevel() === 'full') {
            <div class="tile-row tile-top">
               <span class="tile-chip tile-chip-glyph">
                  <regor-forum-glyph [showFallback]="false" [forumId]="savedMedia().lastForum" />
               </span>
               <span class="tile-chip">
                  {{ savedMedia().size | regorSize }}
                  @if (savedMedia().isAnimated) {
                     <fa-icon [icon]="['fas', 'running']" />
                  }
               </span>
            </div>
            <div class="tile-row tile-bottom">
               <span class="tile-group">
                  @if (savedMedia().commentsCount > 1) {
                     <span class="tile-chip">{{ savedMedia().commentsCount }}x</span>
                  }
                  <span class="tile-chip tile-ago">{{ savedMedia().lastTime | shortAgo }}</span>
               </span>
               <a
                  class="tile-avatar"
                  [routerLink]="['/media-view', savedMedia().lastUserId]"
                  (click)="$event.stopPropagation()"
               >
                  <img [regorProfilePicture]="savedMedia().lastUserName" pictureTarget="SRC" alt="" />
               </a>
            </div>
         }

         @if (hideDetails() && !selectable() && savedMedia().isAnimated && !hideType()) {
            <span class="tile-chip tile-type">
               <fa-icon [icon]="['fas', 'running']" />
            </span>
         }

         @if (selectable()) {
            <div class="tile-check">
               @if (selected()) {
                  <fa-icon icon="check-square" />
               }
               @if (!selected()) {
                  <fa-icon icon="square" />
               }
            </div>
            <div class="tile-row tile-bottom tile-bottom-end">
               @if (savedMedia().commentsCount > 1) {
                  <span class="tile-chip">{{ savedMedia().commentsCount }}x</span>
               }
               @if (savedMedia().isAnimated) {
                  <span class="tile-chip">
                     <fa-icon [icon]="['fas', 'running']" />
                  </span>
               }
               <span class="tile-avatar">
                  <img [regorProfilePicture]="savedMedia().lastUserName" pictureTarget="SRC" alt="" />
               </span>
            </div>
         }
      </div>
   `,
   styleUrls: ['./media-item.component.scss'],
   imports: [
      NgStyle,
      ForumGlyphComponent,
      FaIconComponent,
      RouterLink,
      ProfilePictureDirective,
      SizePipe,
      StillImageComponent,
      ShortAgoPipe,
   ],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MediaItemComponent {
   // #region Properties (9)

   public readonly backendService = inject(BackendService);
   public readonly mediaDataService = inject(MediaDataService);
   private readonly store = inject(Store);

   public animatedImagesEnabled = this.store.selectSignal(SettingsState.getAnimatedImagesEnabled);
   public displayAction = output<IMedia>();
   public displayedAsStill = computed(() => !this.animatedImagesEnabled() && this.savedMedia().isAnimated);
   public detailLevel = input<'full' | 'compact'>('full');
   public hideDetails = input(false);
   public hideType = input(false);
   public savedMedia = input.required<IMedia>();
   public savedMediaUrl = computed(() => this.mediaDataService.getSavedMediaSrc(this.savedMedia(), true));
   public savedMediaSource = computed(() => {
      return {
         'background-image': 'url(' + this.savedMediaUrl() + ')',
      };
   });
   public selectable = input(false);
   public selected = model(false);
   public selectedAction = output<boolean>();

   // #endregion Properties (9)

   // #region Public Methods (1)

   public toggleSelection() {
      this.selected.update((prev) => !prev);
      this.selectedAction.emit(this.selected());
   }

   // #endregion Public Methods (1)
}
