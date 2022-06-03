import { EventEmitter } from '@angular/core';
import { Component, Input, OnInit, Output } from '@angular/core';
import { WithDispose } from '@app/mixins/with-dispose';
import { EssentialDataService } from '@services/data/essential-data.service';
import { Mixin } from 'ts-mixer';

@Component({
   selector: 'regor-forum-badge',
   templateUrl: './forum-badge.component.html',
   styleUrls: ['./forum-badge.component.scss'],
})
export class ForumBadgeComponent extends Mixin(WithDispose) implements OnInit {
   // #region Properties (3)

   @Input()
   public forumId: string;
   public forumName: string;
   @Input()
   public hideActions = false;
   @Input()
   public textToAppend: number | string = '';
   @Output()
   public remove = new EventEmitter();

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor(public essentialDataService: EssentialDataService) {
      super();
   }

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit(): void {
      this.essentialDataService
         .getForumInfo(this.forumId)
         .pipe(this.addAsDisposable())
         .subscribe((forumInfo) => (this.forumName = forumInfo.name));
   }

   // #endregion Public Methods (1)
}
