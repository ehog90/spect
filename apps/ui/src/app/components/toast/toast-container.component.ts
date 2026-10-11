import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from '@services/toast.service';

@Component({
   selector: 'regor-toast-container',
   changeDetection: ChangeDetectionStrategy.OnPush,
   template: `
      <div class="regor-toast-stack" role="status" aria-live="polite">
         @for (toast of toastService.toasts(); track toast.id) {
            <div
               class="regor-toast regor-toast--{{ toast.type }}"
               [class.regor-toast--clickable]="toast.tapToDismiss"
               (click)="toast.tapToDismiss && toastService.dismiss(toast.id)"
            >
               @if (toast.title) {
                  <div class="regor-toast__title">{{ toast.title }}</div>
               }
               <div class="regor-toast__message">{{ toast.message }}</div>
               <button
                  type="button"
                  class="regor-toast__close"
                  aria-label="Bezárás"
                  (click)="$event.stopPropagation(); toastService.dismiss(toast.id)"
               >
                  &times;
               </button>
            </div>
         }
      </div>
   `,
   styleUrls: ['./toast-container.component.scss'],
})
export class ToastContainerComponent {
   protected readonly toastService = inject(ToastService);
}
