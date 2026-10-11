import { Injectable, inject, Type } from '@angular/core';
import { ComponentInputs, RegorModalVariant } from '@app/overlays/modal-ref';
import { RegorModalService } from '@app/overlays/modal.service';

@Injectable({
   providedIn: 'root',
})
export class ModalWindowService {
   private readonly modalService = inject(RegorModalService);

   /**
    * Opens `component` in a full-screen modal and returns its instance.
    * `wrapperClass` keeps the legacy `full-dialog-{transparent|solid|opaque}` strings for
    * backwards compatibility with existing call sites; it is mapped to a modal variant.
    */
   public showModalWindow<T>(
      component: Type<T>,
      parameters: ComponentInputs<T>,
      wrapperClass = 'full-dialog-transparent',
      header = '',
   ): T {
      const ref = this.modalService.open<T>(component, {
         variant: this.resolveVariant(wrapperClass),
         header,
         inputs: parameters,
      });
      return ref.content;
   }

   private resolveVariant(wrapperClass: string): RegorModalVariant {
      if (wrapperClass.includes('opaque')) {
         return 'opaque';
      }
      if (wrapperClass.includes('solid')) {
         return 'solid';
      }
      return 'transparent';
   }
}
