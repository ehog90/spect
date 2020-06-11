import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { IMedia } from '@app/interfaces';
import { BackendService } from '@services/backend.service';
import { GlyphService } from '@services/glyph.service';

@Component({
   selector: 'regor-media-item',
   templateUrl: './media-item.component.html',
   styleUrls: ['./media-item.component.scss'],
})
export class MediaItemComponent implements OnInit {
   // #region Properties (3)

   @Input()
   public selectable = false;
   @Input()
   public selected = false;
   @Input()
   public hideDetails = false;
   @Input()
   public savedMedia: IMedia;
   @Output()
   public displayAction = new EventEmitter<IMedia>();
   @Output()
   public selectedAction = new EventEmitter<boolean>();

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor(public backendService: BackendService, public glyphService: GlyphService) {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit() {}

   public toggleSelection() {
      this.selected = !this.selected;
      this.selectedAction.emit(this.selected);
   }
   // #endregion Public Methods (1)
}
