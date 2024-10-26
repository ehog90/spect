import { Component, EventEmitter, OnInit, ViewChild, inject } from '@angular/core';
import { IWatchedForum } from '@app/interfaces';
import { BackendService } from '@services/backend.service';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { FormsModule } from '@angular/forms';
import { ForumColoringDirective } from '../../directives/forum-coloring.directive';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { SafeHtmlPipe } from '@pipes/safe-html.pipe';

@Component({
   selector: 'regor-forum-editor-dialog',
   templateUrl: './forum-editor-dialog.component.html',
   styleUrls: ['./forum-editor-dialog.component.scss'],
   standalone: true,
   imports: [FormsModule, ForumColoringDirective, FaIconComponent, SafeHtmlPipe],
})
export class ForumEditorDialogComponent implements OnInit {
   bsModalRef = inject(BsModalRef);

   // #region Properties (2)

   public save = new EventEmitter<IWatchedForum>();
   public watchedForum: IWatchedForum;

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (2)

   // #region Constructors (1)

   constructor() {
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
