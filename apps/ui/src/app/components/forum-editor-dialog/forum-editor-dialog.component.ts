import { Component, EventEmitter, OnInit, ViewChild } from '@angular/core';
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

   constructor(
      public bsModalRef: BsModalRef,
      backendService: BackendService,
   ) {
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

   public uploadSvg(uploadElement: HTMLInputElement) {
      const reader = new FileReader();
      reader.onload = () => {
         this.watchedForum.visualData.icon = reader.result.toString();
      };
      reader.readAsText(uploadElement.files[0]);
   }

   public removeSvg() {
      this.watchedForum.visualData.icon = null;
   }

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit() {}

   // #endregion Public Methods (1)
}
