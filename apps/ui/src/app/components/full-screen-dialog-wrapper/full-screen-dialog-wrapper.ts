import { PlatformLocation } from '@angular/common';
import {
   Component,
   ComponentFactoryResolver,
   HostListener,
   OnDestroy,
   OnInit,
   ViewChild,
   ViewContainerRef,
} from '@angular/core';
import { Router } from '@angular/router';
import { ObservableComponent } from '@components-base/observable.component';
import { BsModalRef, BsModalService } from 'ngx-bootstrap/modal';

type PartialComponent<T> = {
   [P in keyof T]?: T[P];
};

@Component({
   selector: 'regor-full-screen-dialog-wrapper',
   templateUrl: './full-screen-dialog-wrapper.component.html',
   styleUrls: ['./full-screen-dialog-wrapper.component.scss'],
})
export class FullScreenDialogWrapperComponent extends ObservableComponent implements OnInit, OnDestroy {
   // #region Properties (4)

   public static AllViews = 0;

   @ViewChild('viewContainer', { read: ViewContainerRef, static: true })
   public viewContainer: ViewContainerRef;

   public headerText = '';
   public viewIndex;

   // #endregion Properties (4)

   // #region Constructors (1)

   constructor(
      public bsModalRef: BsModalRef,
      public bsModalService: BsModalService,
      private location: PlatformLocation,
      private router: Router,
      private componentFactoryResolver: ComponentFactoryResolver
   ) {
      super();
   }

   // #endregion Constructors (1)

   // #region Public Methods (5)

   @HostListener('window:popstate', ['$event'])
   public onPopState(_) {
      if (FullScreenDialogWrapperComponent.AllViews === this.viewIndex) {
         this.close();
      }
   }

   public addComponent<T>(component, initialConfig: Partial<T>, headerText: string = ''): T {
      this.viewContainer.clear();
      const factory = this.componentFactoryResolver.resolveComponentFactory(component);
      this.headerText = headerText;
      const componentInstance = this.viewContainer.createComponent(factory).instance as T;
      // tslint:disable-next-line:forin
      for (const key in initialConfig) {
         componentInstance[key] = initialConfig[key];
      }
      return componentInstance;
   }

   public close() {
      this.bsModalRef.hide();
      FullScreenDialogWrapperComponent.AllViews -= 1;
   }

   public ngOnDestroy() {}

   public ngOnInit() {
      FullScreenDialogWrapperComponent.AllViews += 1;
      this.viewIndex = FullScreenDialogWrapperComponent.AllViews;
      this.location.pushState(this.viewIndex, 'modal_' + Date.now, null);

      const routerChangesSubscription = this.router.events.subscribe((c) => {
         for (let i = 1; i <= this.bsModalService.getModalsCount(); i++) {
            this.bsModalService.hide(i);
         }
      });
      this.addSubscription(routerChangesSubscription);
   }

   // #endregion Public Methods (5)
}
