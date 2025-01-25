import { Component, Input, computed, inject, input, model, output } from '@angular/core';
import { IMedia } from '@app/interfaces';
import { BackendService } from '@services/backend.service';
import { MediaDataService } from '@services/data/media-data.service';
import { NgStyle } from '@angular/common';
import { ForumGlyphComponent } from '../../forum-glyph/forum-glyph.component';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { RouterLink } from '@angular/router';
import { ProfilePictureDirective } from '../../../directives/profile-picture.directive';
import { TextLimitPipe } from '@pipes/text-limit.pipe';
import { SizePipe } from '@pipes/size.pipe';

@Component({
   selector: 'regor-media-item',
   template: `
      <div
         class="media-outer text-primary"
         (click)="selectable() ? toggleSelection() : displayAction.emit(savedMedia())"
         [ngStyle]="savedMediaSource()"
      >
         @if (!hideDetails() && !selectable()) {
            <div
               class="media-inner text-primary d-flex align-items-start justify-content-between flex-column"
            >
               <div class="spect-text-on-pic top p-1 d-flex w-100 justify-content-between flex-row">
                  <regor-forum-glyph [showFallback]="false" [forumId]="savedMedia().lastForum" />
                  <ng-template #fallbackForum>
                     <span>{{ savedMedia().lastForum | textLimit: 2 }}</span>
                  </ng-template>
                  <span
                     >{{ savedMedia().size | regorSize }}
                     @if (savedMedia().isAnimated) {
                        <fa-icon [icon]="['fas', 'running']" />
                     }
                  </span>
               </div>
               <div
                  class="meta spect-text-on-pic bottom p-1 d-flex w-100 justify-content-between align-items-center flex-row"
               >
                  @if (savedMedia().commentsCount > 1) {
                     <span> {{ savedMedia().commentsCount }}x </span>
                  } @else {
                     <span></span>
                  }
                  <a [routerLink]="['/media-view', savedMedia().lastUserId]">
                     <img
                        class="rounded-circle small-avatar border-primary border"
                        [regorProfilePicture]="savedMedia().lastUserName"
                        pictureTarget="SRC"
                     />
                  </a>
               </div>
            </div>
         }
         @if (hideDetails() && !selectable()) {
            <div class="media-inner d-flex align-items-center justify-content-center flex-column">
               @if (savedMedia().isAnimated && !hideType()) {
                  <fa-icon [icon]="['fas', 'running']" />
               }
            </div>
         }
         @if (selectable()) {
            <div class="media-inner d-flex align-items-center justify-content-between flex-column">
               <div class="d-flex flex-grow-1 align-items-center">
                  <h2 class="m-0 text-primary cursor-pointer">
                     @if (selected) {
                        <fa-icon icon="check-square" />
                     }
                     @if (!selected) {
                        <fa-icon icon="square" />
                     }
                  </h2>
               </div>
               <div
                  class="meta spect-text-on-pic bottom p-1 d-flex w-100 justify-content-end align-items-center flex-row"
               >
                  @if (savedMedia().commentsCount > 1) {
                     <span class="me-2"> {{ savedMedia().commentsCount }}x </span>
                  }
                  @if (savedMedia().isAnimated) {
                     <span class="me-2"> <fa-icon [icon]="['fas', 'running']" /></span>
                  }
                  <a>
                     <img
                        class="rounded-circle small-avatar border-primary border"
                        [regorProfilePicture]="savedMedia().lastUserName"
                        pictureTarget="SRC"
                     />
                  </a>
               </div>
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
      TextLimitPipe,
      SizePipe,
   ],
})
export class MediaItemComponent {
   // #region Properties (9)

   public readonly backendService = inject(BackendService);
   public readonly mediaDataService = inject(MediaDataService);

   public displayAction = output<IMedia>();
   public hideDetails = input(false);
   public hideType = input(false);
   public savedMedia = input.required<IMedia>();
   public savedMediaSource = computed(() => {
      return {
         'background-image': 'url(' + this.mediaDataService.getSavedMediaSrc(this.savedMedia(), true) + ')',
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
