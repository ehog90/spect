import {
   Component,
   ElementRef,
   HostListener,
   inject,
   reflectComponentType,
   Type,
   ViewContainerRef,
   viewChild,
} from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { ComponentInputs, RegorModalRef, RegorModalSize } from './modal-ref';

/**
 * Self-contained modal chrome. Created dynamically by RegorModalService and attached to body:
 * a bordered, centered panel (a bottom sheet on phones) over a moderate backdrop. Hosts a
 * dynamically-created content component and provides the header, Esc/backdrop close and
 * internal scrolling with a body scroll-lock.
 */
@Component({
   selector: 'regor-dialog',
   imports: [FaIconComponent],
   template: `
      <div
         #backdrop
         class="regor-modal regor-modal--{{ size }}"
         [class.regor-modal--tinted]="tint() !== null"
         [style.--bs-primary]="tint()?.primary ?? null"
         [style.--bs-primary-rgb]="tint()?.primaryRgb ?? null"
         [style.--modal-dark]="tint()?.dark ?? null"
         (click)="onBackdrop()"
      >
         <div
            #sheet
            class="regor-modal__dialog"
            [class.regor-modal__dialog--fill]="fill"
            role="dialog"
            aria-modal="true"
            [attr.aria-label]="header"
            (click)="$event.stopPropagation()"
         >
            <div
               class="regor-modal__bar"
               (pointerdown)="dragStart($event)"
               (pointermove)="dragMove($event)"
               (pointerup)="dragEnd($event)"
               (pointercancel)="dragEnd($event)"
            >
               <h2 class="regor-modal__title">{{ header }}</h2>
               <button type="button" class="regor-modal__close" aria-label="Bezárás" (click)="close()">
                  <fa-icon [icon]="['fas', 'times']" />
               </button>
            </div>
            <div
               class="regor-modal__content"
               [class.regor-modal__content--flush]="!padded"
               [class.regor-modal__content--fill]="fill"
            >
               <ng-template #contentHost />
            </div>
         </div>
      </div>
   `,
})
export class RegorDialogComponent {
   protected readonly modalRef = inject(RegorModalRef);
   protected readonly tint = this.modalRef.tint;
   public readonly contentHost = viewChild('contentHost', { read: ViewContainerRef });

   private readonly sheet = viewChild<ElementRef<HTMLElement>>('sheet');
   private readonly backdrop = viewChild<ElementRef<HTMLElement>>('backdrop');
   private drag: {
      pointerId: number;
      startY: number;
      lastY: number;
      lastTime: number;
      velocity: number;
   } | null = null;

   public size: RegorModalSize = 'md';
   public header = '';
   public padded = true;
   public fill = false;

   @HostListener('document:keydown.escape')
   public close(): void {
      this.modalRef.hide();
   }

   public onBackdrop(): void {
      this.modalRef.hide();
   }

   /** Swipe-to-dismiss on the phone bottom sheet: the header (grabber) drags the sheet down. */
   public dragStart(event: PointerEvent): void {
      const isSheet = window.matchMedia('(max-width: 575.98px)').matches;
      if (!isSheet || !event.isPrimary || (event.target as HTMLElement).closest('.regor-modal__close')) {
         return;
      }
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
      this.drag = {
         pointerId: event.pointerId,
         startY: event.clientY,
         lastY: event.clientY,
         lastTime: event.timeStamp,
         velocity: 0,
      };
      this.sheet()!.nativeElement.style.animation = 'none';
      this.sheet()!.nativeElement.style.transition = 'none';
   }

   public dragMove(event: PointerEvent): void {
      if (!this.drag || event.pointerId !== this.drag.pointerId) {
         return;
      }
      const elapsed = event.timeStamp - this.drag.lastTime;
      if (elapsed > 0) {
         this.drag.velocity = (event.clientY - this.drag.lastY) / elapsed;
      }
      this.drag.lastY = event.clientY;
      this.drag.lastTime = event.timeStamp;
      this.moveSheet(Math.max(0, event.clientY - this.drag.startY));
   }

   public dragEnd(event: PointerEvent): void {
      const drag = this.drag;
      if (!drag || event.pointerId !== drag.pointerId) {
         return;
      }
      this.drag = null;
      const sheet = this.sheet()!.nativeElement;
      const distance = Math.max(0, event.clientY - drag.startY);
      const dismiss =
         event.type === 'pointerup' && (distance > sheet.offsetHeight * 0.3 || drag.velocity > 0.6);
      sheet.style.transition = 'transform 0.22s cubic-bezier(0.2, 0.8, 0.3, 1)';
      if (dismiss) {
         this.moveSheet(sheet.offsetHeight, 1);
         setTimeout(() => this.modalRef.hide(), 200);
      } else {
         this.moveSheet(0);
      }
   }

   private moveSheet(offset: number, fade?: number): void {
      const sheet = this.sheet()!.nativeElement;
      sheet.style.transform = `translateY(${offset}px)`;
      const progress = fade ?? Math.min(1, offset / sheet.offsetHeight);
      this.backdrop()!.nativeElement.style.setProperty('--regor-modal-fade', String(1 - progress));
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
