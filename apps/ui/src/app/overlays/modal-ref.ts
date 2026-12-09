import { InputSignal, ModelSignal, signal } from '@angular/core';
import { Observable, Subject } from 'rxjs';

/** Colours a modal takes from its content: the accent, its RGB channels and the deep surface. */
export type ModalTint = { primary: string; primaryRgb: string; dark: string };

/**
 * Maps a component's public members to assignable inputs: an InputSignal/ModelSignal key
 * accepts its unwrapped value type; any other key accepts the property type as-is.
 * (Ported from the old FullScreenDialogWrapperComponent.)
 */
export type ComponentInputs<T> = {
   [K in keyof T]?: T[K] extends InputSignal<infer V> | ModelSignal<infer V> ? V : T[K];
};

/**
 * `md` suits forms; `lg` suits wide content such as heatmaps, galleries and user files;
 * `side` is `lg` that becomes a full-height panel docked to the right on very large screens.
 */
export type RegorModalSize = 'md' | 'lg' | 'xl' | 'side';

/**
 * Handle to an open modal (replaces ngx-bootstrap `BsModalRef`).
 * Injected into modal content components; `hide()`/`close()` dismiss the modal.
 */
export class RegorModalRef<T = unknown> {
   /** The instance of the content component shown in the modal. */
   public content!: T;

   /** Set by content that wants the modal chrome tinted (null keeps the theme colours). */
   public readonly tint = signal<ModalTint | null>(null);

   private readonly closed = new Subject<void>();
   public readonly onClose: Observable<void> = this.closed.asObservable();
   private isClosed = false;

   constructor(private readonly closer: (ref: RegorModalRef) => void) {}

   public hide(): void {
      this.close();
   }

   public close(): void {
      if (this.isClosed) {
         return;
      }
      this.isClosed = true;
      this.closer(this);
      this.closed.next();
      this.closed.complete();
   }
}
