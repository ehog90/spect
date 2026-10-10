import { Injectable, inject } from '@angular/core';
import {
   ComponentInputs,
   FullScreenDialogWrapperComponent,
} from '@components/full-screen-dialog-wrapper/full-screen-dialog-wrapper';
import { BsModalService } from 'ngx-bootstrap/modal';

@Injectable({
   providedIn: 'root',
})
export class ModalWindowService {
   private bsModalService = inject(BsModalService);

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   constructor() {}

   public showModalWindow<T>(
      component: any,
      parameters: ComponentInputs<T>,
      wrapperClass = 'modal-lg full-dialog-transparent',
      header = '',
   ): T {
      const wrapperRef = this.bsModalService.show(FullScreenDialogWrapperComponent, {
         class: wrapperClass,
         animated: false,
      }).content as FullScreenDialogWrapperComponent;
      return wrapperRef.addComponent<T>(component as T, parameters, header);
   }
}
