import { Injectable } from '@angular/core';
import { FullScreenDialogWrapperComponent } from '@components/full-screen-dialog-wrapper/full-screen-dialog-wrapper';
import { BsModalService } from 'ngx-bootstrap/modal';

@Injectable({
   providedIn: 'root',
})
export class ModalWindowService {
   constructor(private bsModalService: BsModalService) {}

   public showModalWindow<T>(
      component: any,
      parameters: Partial<T>,
      wrapperClass: string = 'modal-lg full-dialog-transparent',
      header: string | null = null
   ): T {
      const wrapperRef = this.bsModalService.show(FullScreenDialogWrapperComponent, {
         class: wrapperClass,
         animated: false,
      }).content as FullScreenDialogWrapperComponent;
      return wrapperRef.addComponent<T>(component as T, parameters, header);
   }
}
