import { Component, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { IMedia } from '@app/interfaces';
import { BackendService } from '@services/backend.service';
import { MediaDataService } from '@services/data/media-data.service';

@Component({
   selector: 'regor-media-item',
   templateUrl: './media-item.component.html',
   styleUrls: ['./media-item.component.scss'],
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
