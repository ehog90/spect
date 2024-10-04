import { Component, HostListener, inject, OnInit, ViewChild, ViewContainerRef } from '@angular/core';
import { Router } from '@angular/router';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { BsModalRef, BsModalService } from 'ngx-bootstrap/modal';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { MediaModalViewComponent } from '@components/media/media-modal-view/media-modal-view.component';

@UntilDestroy()
@Component({
   selector: 'regor-full-screen-dialog-wrapper',
   templateUrl: './full-screen-dialog-wrapper.component.html',
   styleUrls: ['./full-screen-dialog-wrapper.component.scss'],
   standalone: true,
   imports: [FaIconComponent, MediaModalViewComponent],
})
export class FullScreenDialogWrapperComponent implements OnInit {
   // #region Properties (4)

   // eslint-disable-next-line @typescript-eslint/naming-convention
   public static AllViews = 0;
   @ViewChild('viewContainer', { read: ViewContainerRef, static: true })
   public viewContainerRef: ViewContainerRef;

   public headerText = '';
   public viewIndex;

   // #endregion Properties (4)

   // #region Constructors (1)

   constructor(
      public bsModalRef: BsModalRef,
      public bsModalService: BsModalService,
      private router: Router,
   ) {}

   // #endregion Constructors (1)

   // #region Public Methods (5)

   @HostListener('window:popstate', ['$event'])
   public onPopState(_) {
      if (FullScreenDialogWrapperComponent.AllViews === this.viewIndex) {
         this.close();
      }
   }

   public addComponent<T>(component, initialConfig: Partial<T>, headerText = '') {
      this.headerText = headerText;
      const componentRef = this.viewContainerRef.createComponent(component);
      const componentInstance = componentRef.instance as T;
      Object.assign(componentInstance, initialConfig);
      componentRef.changeDetectorRef.detectChanges();
      return componentInstance;
   }

   public close() {
      this.bsModalRef.hide();
      FullScreenDialogWrapperComponent.AllViews -= 1;
   }

   public ngOnInit() {
      FullScreenDialogWrapperComponent.AllViews += 1;
      this.viewIndex = FullScreenDialogWrapperComponent.AllViews;
      // this.location.pushState(this.viewIndex, 'modal_' + Date.now, null);
      this.router.events.pipe(untilDestroyed(this)).subscribe((c) => {
         for (let i = 1; i <= this.bsModalService.getModalsCount(); i++) {
            this.bsModalService.hide(i);
         }
      });
   }

   // #endregion Public Methods (5)
}
