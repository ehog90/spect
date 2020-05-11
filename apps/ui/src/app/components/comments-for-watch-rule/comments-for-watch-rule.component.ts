import { Component, OnInit } from '@angular/core';
import { IComment, IWatchRule } from '@app/interfaces';
import { BsModalRef } from 'ngx-bootstrap/modal';

@Component({
   selector: 'regor-comments-for-watch-rule',
   templateUrl: './comments-for-watch-rule.component.html',
   styleUrls: ['./comments-for-watch-rule.component.scss'],
})
export class CommentsForWatchRuleComponent implements OnInit {
   // #region Properties (2)

   public comments: IComment[] = [];
   public rule: IWatchRule;

   // #endregion Properties (2)

   // #region Constructors (1)

   constructor(public modalRef: BsModalRef) {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit() {}

   // #endregion Public Methods (1)
}
