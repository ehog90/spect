import { Component, Input, OnInit, inject, output } from '@angular/core';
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
         (click)="selectable ? toggleSelection() : displayAction.emit(savedMedia)"
         [ngStyle]="getSavedMediaSrc(savedMedia)"
      >
         @if (!hideDetails && !selectable) {
            <div
               class="media-inner text-primary d-flex align-items-start justify-content-between flex-column"
            >
               <div class="spect-text-on-pic top p-1 d-flex w-100 justify-content-between flex-row">
                  <regor-forum-glyph
                     [showFallback]="false"
                     [forumId]="savedMedia.lastForum"
                  ></regor-forum-glyph>
                  <ng-template #fallbackForum>
                     <span>{{ savedMedia.lastForum | textLimit: 2 }}</span>
                  </ng-template>
                  <span
                     >{{ savedMedia.size | regorSize }}
                     @if (savedMedia.isAnimated) {
                        <fa-icon [icon]="['fas', 'running']"></fa-icon>
                     }
                  </span>
               </div>
               <div
                  class="meta spect-text-on-pic bottom p-1 d-flex w-100 justify-content-between align-items-center flex-row"
               >
                  @if (savedMedia.commentsCount > 1) {
                     <span> {{ savedMedia.commentsCount }}x </span>
                  } @else {
                     <span></span>
                  }
                  <a [routerLink]="['/media-view', savedMedia.lastUserId]">
                     <img
                        class="rounded-circle small-avatar border-primary border"
                        [regorProfilePicture]="savedMedia.lastUserName"
                        pictureTarget="SRC"
                     />
                  </a>
               </div>
            </div>
         }
         @if (hideDetails && !selectable) {
            <div class="media-inner d-flex align-items-center justify-content-center flex-column">
               @if (savedMedia.isAnimated) {
                  <div>GIF</div>
               }
            </div>
         }
         @if (selectable) {
            <div class="media-inner d-flex align-items-center justify-content-between flex-column">
               <div class="d-flex flex-grow-1 align-items-center">
                  <h2 class="m-0 text-primary cursor-pointer">
                     @if (selected) {
                        <fa-icon icon="check-square"></fa-icon>
                     }
                     @if (!selected) {
                        <fa-icon icon="square"></fa-icon>
                     }
                  </h2>
               </div>
               <div
                  class="meta spect-text-on-pic bottom p-1 d-flex w-100 justify-content-end align-items-center flex-row"
               >
                  @if (savedMedia.commentsCount > 1) {
                     <span class="me-2"> {{ savedMedia.commentsCount }}x </span>
                  }
                  @if (savedMedia.isAnimated) {
                     <span class="me-2"> <fa-icon [icon]="['fas', 'running']"></fa-icon></span>
                  }
                  <a>
                     <img
                        class="rounded-circle small-avatar border-primary border"
                        [regorProfilePicture]="savedMedia.lastUserName"
                        pictureTarget="SRC"
                     />
                  </a>
               </div>
            </div>
         }
      </div>
   `,
   styleUrls: ['./media-item.component.scss'],
   standalone: true,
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
   // #region Properties (8)

   public readonly backendService = inject(BackendService);
   public readonly mediaDataService = inject(MediaDataService);

   // #endregion Public Methods (2)
   public displayAction = output<IMedia>();
   @Input()
   public hideDetails = false;
   @Input()
   public savedMedia: IMedia;
   @Input()
   public selectable = false;
   @Input()
   public selected = false;
   // #endregion Public Methods (2)
   public selectedAction = output<boolean>();

   // #endregion Properties (8)

   // #region Public Methods (2)

   public getSavedMediaSrc(savedMedia: IMedia) {
      return { 'background-image': 'url(' + this.mediaDataService.getSavedMediaSrc(savedMedia, true) + ')' };
   }

   public toggleSelection() {
      this.selected = !this.selected;
      this.selectedAction.emit(this.selected);
   }

   // #endregion Public Methods (2)
}
