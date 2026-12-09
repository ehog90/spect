import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { WatchedForum } from '@app/types/forum.type';
import { RegorModalRef } from '@app/overlays/modal-ref';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { SafeHtmlPipe } from '@pipes/safe-html.pipe';
import { Subject } from 'rxjs';
import { CommentUserBadgeComponent } from '../comment/comment-user-badge/comment-user-badge.component';
import { UiButtonComponent } from '../ui/button/ui-button.component';
import { WatchedForumCardComponent } from '../watch-settings/watched-forum-card/watched-forum-card.component';

const DEFAULT_BACKGROUND = '#333333';
const DEFAULT_FOREGROUND = '#FF9900';
const MIN_READABLE_CONTRAST = 3;

const luminance = (hex: string): number => {
   const channels = [1, 3, 5].map((start) => {
      const value = parseInt(hex.substring(start, start + 2), 16) / 255;
      return value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
   });
   return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
};

@Component({
   selector: 'regor-forum-editor-dialog',
   templateUrl: './forum-editor-dialog.component.html',
   styleUrls: ['./forum-editor-dialog.component.scss'],
   imports: [
      CommentUserBadgeComponent,
      FaIconComponent,
      SafeHtmlPipe,
      UiButtonComponent,
      WatchedForumCardComponent,
   ],
})
export class ForumEditorDialogComponent {
   private readonly bsModalRef = inject(RegorModalRef);

   // #region Properties (11)

   public readonly sampleTime = new Date();
   public readonly save = new Subject<WatchedForum>();
   public readonly watchedForum = input<WatchedForum>();

   public readonly disqusId = linkedSignal(() => this.watchedForum()?.disqusID ?? '');
   public readonly name = linkedSignal(() => this.watchedForum()?.name ?? '');
   public readonly backgroundColor = linkedSignal(
      () => this.watchedForum()?.visualData?.backgroundColor ?? DEFAULT_BACKGROUND,
   );
   public readonly foregroundColor = linkedSignal(
      () => this.watchedForum()?.visualData?.foregroundColor ?? DEFAULT_FOREGROUND,
   );
   public readonly icon = linkedSignal<string | null>(() => this.watchedForum()?.visualData?.icon ?? null);
   public readonly iconError = signal<string | null>(null);

   public readonly isEdit = computed(() => !!this.watchedForum());
   public readonly isValid = computed(() => !!(this.name().trim() && this.disqusId().trim()));
   public readonly preview = computed<WatchedForum>(() => ({
      ...this.watchedForum(),
      disqusID: this.disqusId().trim(),
      name: this.name().trim(),
      visualData: {
         backgroundColor: this.backgroundColor(),
         foregroundColor: this.foregroundColor(),
         icon: this.icon(),
      },
   }));
   public readonly contrast = computed(() => {
      const [lighter, darker] = [luminance(this.backgroundColor()), luminance(this.foregroundColor())].sort(
         (a, b) => b - a,
      );
      return (lighter + 0.05) / (darker + 0.05);
   });
   public readonly isLowContrast = computed(() => this.contrast() < MIN_READABLE_CONTRAST);

   // #endregion Properties (11)

   // #region Public Methods (5)

   public cancel() {
      this.bsModalRef.hide();
   }

   public removeSvg() {
      this.icon.set(null);
      this.iconError.set(null);
   }

   public submit() {
      if (!this.isValid()) {
         return;
      }
      this.save.next(this.preview());
      this.bsModalRef.hide();
   }

   public uploadSvg(uploadElement: HTMLInputElement) {
      const file = uploadElement.files?.[0];
      if (!file) {
         return;
      }
      const reader = new FileReader();
      reader.onload = () => {
         const content = reader.result?.toString() ?? '';
         if (content.includes('<svg')) {
            this.icon.set(content);
            this.iconError.set(null);
         } else {
            this.iconError.set('A fájl nem érvényes SVG.');
         }
      };
      reader.readAsText(file);
      uploadElement.value = '';
   }

   public inputValue(event: Event): string {
      return (event.target as HTMLInputElement).value;
   }

   // #endregion Public Methods (5)
}
