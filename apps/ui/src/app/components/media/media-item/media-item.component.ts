import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { IMedia } from '@app/interfaces';
import { BackendService } from '@services/backend.service';

@Component({
   selector: 'regor-media-item',
   templateUrl: './media-item.component.html',
   styleUrls: ['./media-item.component.scss'],
})
export class MediaItemComponent implements OnInit {
   // #region Properties (6)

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

   // #endregion Properties (6)

   // #region Constructors (1)

   constructor(public backendService: BackendService) {}

   // #endregion Constructors (1)

   // #region Public Methods (2)

   public ngOnInit() {}

   public toggleSelection() {
      this.selected = !this.selected;
      this.selectedAction.emit(this.selected);
   }

   // #endregion Public Methods (2)
}
