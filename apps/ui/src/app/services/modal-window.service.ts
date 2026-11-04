import { Injectable, inject, Type } from '@angular/core';
import { ComponentInputs, RegorModalSize } from '@app/overlays/modal-ref';
import { RegorModalService } from '@app/overlays/modal.service';

@Injectable({
   providedIn: 'root',
})
export class ModalWindowService {
   private readonly modalService = inject(RegorModalService);

   /** Opens `component` in a modal panel (a bottom sheet on phones) and returns its instance. */
   public showModalWindow<T>(
      component: Type<T>,
      parameters: ComponentInputs<T>,
      size: RegorModalSize = 'md',
      header = '',
      padded = true,
      fill = false,
   ): T {
      const ref = this.modalService.open<T>(component, {
         size,
         header,
         padded,
         fill,
         inputs: parameters,
      });
      return ref.content;
   }
}
