import { Component, EventEmitter, OnInit } from '@angular/core';
import { IWatchedForum } from '@app/interfaces';
import { BackendService } from '@services/backend.service';
import { BsModalRef } from 'ngx-bootstrap/modal';

@Component({
   selector: 'regor-forum-editor-dialog',
   templateUrl: './forum-editor-dialog.component.html',
   styleUrls: ['./forum-editor-dialog.component.scss'],
})
export class ForumEditorDialogComponent implements OnInit {
   // #region Properties (2)

   public save = new EventEmitter<IWatchedForum>();
   public watchedForum: IWatchedForum;

   // #endregion Properties (2)

   // #region Constructors (1)

   constructor(public bsModalRef: BsModalRef, backendService: BackendService) {
      this.watchedForum = {
         name: '',
         disqusID: '',
         visualData: {
            backgroundColor: '#333333',
            foregroundColor: '#FF9900',
            icon: null,
         },
      };
   }

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit() {}

   // #endregion Public Methods (1)
}
