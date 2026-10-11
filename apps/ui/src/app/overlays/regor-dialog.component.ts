import {
   ChangeDetectionStrategy,
   Component,
   HostListener,
   inject,
   reflectComponentType,
   Type,
   ViewContainerRef,
   viewChild,
} from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { ComponentInputs, RegorModalRef, RegorModalVariant } from './modal-ref';

/**
 * Self-contained full-screen modal chrome (replaces the ngx-bootstrap-based
 * FullScreenDialogWrapperComponent). Created dynamically by RegorModalService and attached to
 * body. Hosts a dynamically-created content component, provides the dismiss bar + header,
 * Esc/backdrop close, and body-scroll-locked internal scrolling.
 */
@Component({
   selector: 'regor-dialog',
   changeDetection: ChangeDetectionStrategy.OnPush,
   imports: [FaIconComponent],
   template: `
      <div class="regor-modal regor-modal--{{ variant }}" (click)="onBackdrop()">
         <div class="regor-modal__dialog" (click)="$event.stopPropagation()">
            <div class="regor-modal__bar">
               <h2 class="regor-modal__title">{{ header }}</h2>
               <button type="button" class="regor-modal__close" aria-label="Bezárás" (click)="close()">
                  <fa-icon [icon]="['fas', 'times']" />
               </button>
            </div>
            <div class="regor-modal__content">
               <ng-template #contentHost />
            </div>
         </div>
      </div>
   `,
})
export class RegorDialogComponent {
   private readonly modalRef = inject(RegorModalRef);
   public readonly contentHost = viewChild('contentHost', { read: ViewContainerRef });

   public variant: RegorModalVariant = 'transparent';
   public header = '';

   @HostListener('document:keydown.escape')
   public close(): void {
      this.modalRef.hide();
   }

   public onBackdrop(): void {
      this.modalRef.hide();
   }

   /** Creates the content component inside the dialog and applies inputs/properties. */
   public createContent<T>(component: Type<T>, inputs: ComponentInputs<T>): T {
      const componentRef = this.contentHost()!.createComponent(component);
      const instance = componentRef.instance as T;
      const inputNames = new Set(reflectComponentType(component)?.inputs.map((i) => i.propName));
      for (const [key, value] of Object.entries(inputs)) {
         if (inputNames.has(key)) {
            componentRef.setInput(key, value);
         } else {
            (instance as Record<string, unknown>)[key] = value;
         }
      }
      return instance;
   }
}
