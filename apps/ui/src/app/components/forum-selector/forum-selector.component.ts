import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { IWatchedForum } from '@app/interfaces';
import { EssentialDataService } from '@services/data/essential-data.service';

@Component({
   selector: 'regor-forum-selector',
   templateUrl: './forum-selector.component.html',
   styleUrls: ['./forum-selector.component.scss']
})
export class ForumSelectorComponent implements OnInit {
   // #region Properties (3)

   private _selectedForum = 'all';

   @Output()
   public forumSelect = new EventEmitter<string>();
   public forums: IWatchedForum[] = [];

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor(private essentialDataService: EssentialDataService) {}

   // #endregion Constructors (1)

   // #region Public Accessors (2)

   public get selectedForum(): string {
      return this._selectedForum;
   }

   @Input()
   public set selectedForum(value: string) {
      this._selectedForum = value;
      this.forumSelect.emit(value);
   }

   // #endregion Public Accessors (2)

   // #region Public Methods (1)

   public ngOnInit() {
      this.essentialDataService
         .getEssentialData()
         .subscribe(essentialData => (this.forums = essentialData.watchedForums));
   }

   // #endregion Public Methods (1)
}
