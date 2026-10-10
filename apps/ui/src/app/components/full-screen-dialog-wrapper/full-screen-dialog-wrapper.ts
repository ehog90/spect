import {
   Component,
   HostListener,
   inject,
   OnInit,
   InputSignal,
   ModelSignal,
   ViewContainerRef,
   viewChild,
   ViewChild,
   reflectComponentType,
} from '@angular/core';
import { Router } from '@angular/router';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { BsModalRef, BsModalService } from 'ngx-bootstrap/modal';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { MediaModalViewComponent } from '@components/media/media-modal-view/media-modal-view.component';

export type ComponentInputs<T> = {
   [K in keyof T]?: T[K] extends InputSignal<infer V> | ModelSignal<infer V> ? V : T[K];
};

@UntilDestroy()
@Component({
   selector: 'regor-full-screen-dialog-wrapper',
   template: `
      <div class="wrapper">
         <div class="d-flex justify-content-between align-content-center dismiss-bar color-primary">
            <h2>{{ headerText }}</h2>
            <button class="btn me-2 me-2 text-danger" (click)="close()">
               <fa-icon [icon]="['fas', 'times']" />
            </button>
         </div>
         <ng-template #viewContainer />
      </div>
   `,
   styleUrls: ['./full-screen-dialog-wrapper.component.scss'],
   imports: [FaIconComponent, MediaModalViewComponent],
})
export class FullScreenDialogWrapperComponent implements OnInit {
   bsModalRef = inject(BsModalRef);
   bsModalService = inject(BsModalService);
   private router = inject(Router);

   // #region Properties (4)

   public static AllViews = 0;
   @ViewChild('viewContainer', { read: ViewContainerRef, static: true })
   public viewContainerRef: ViewContainerRef;

   public headerText = '';
   public viewIndex;

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (4)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (5)

   @HostListener('window:popstate', ['$event'])
   public onPopState(_) {
      if (FullScreenDialogWrapperComponent.AllViews === this.viewIndex) {
         this.close();
      }
   }

   public addComponent<T>(component, initialConfig: ComponentInputs<T>, headerText = '') {
      this.headerText = headerText;
      const componentRef = this.viewContainerRef.createComponent(component);
      const componentInstance = componentRef.instance as T;
      const inputNames = new Set(reflectComponentType(component)?.inputs.map((input) => input.propName));
      for (const [key, value] of Object.entries(initialConfig)) {
         if (inputNames.has(key)) {
            componentRef.setInput(key, value);
         } else {
            componentInstance[key] = value;
         }
      }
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
