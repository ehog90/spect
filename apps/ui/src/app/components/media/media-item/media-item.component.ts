import { Component, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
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
   templateUrl: './media-item.component.html',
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

   @Output()
   public displayAction = new EventEmitter<IMedia>();
   @Input()
   public hideDetails = false;
   @Input()
   public savedMedia: IMedia;
   @Input()
   public selectable = false;
   @Input()
   public selected = false;
   @Output()
   public selectedAction = new EventEmitter<boolean>();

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
