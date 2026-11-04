import { ChangeDetectorRef, Component, EventEmitter, OnInit, ViewChild, inject } from '@angular/core';
import { WatchedForum } from '@app/types/forum.type';
import { BackendService } from '@services/backend.service';
import { RegorModalRef } from '@app/overlays/modal-ref';
import { FormsModule } from '@angular/forms';
import { ForumColoringDirective } from '../../directives/forum-coloring.directive';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { SafeHtmlPipe } from '@pipes/safe-html.pipe';

@Component({
   selector: 'regor-forum-editor-dialog',
   templateUrl: './forum-editor-dialog.component.html',
   styleUrls: ['./forum-editor-dialog.component.scss'],
   imports: [FormsModule, ForumColoringDirective, FaIconComponent, SafeHtmlPipe],
})
export class ForumEditorDialogComponent implements OnInit {
   bsModalRef = inject(RegorModalRef);
   private readonly cdr = inject(ChangeDetectorRef);

   // #region Properties (2)

   public save = new EventEmitter<WatchedForum>();
   public watchedForum: WatchedForum;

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
         this.cdr.markForCheck();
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
