import {
   ApplicationRef,
   ComponentRef,
   createComponent,
   effect,
   EnvironmentInjector,
   inject,
   Injectable,
   Injector,
   signal,
   Type,
} from '@angular/core';
import { Router } from '@angular/router';
import { ComponentInputs, RegorModalRef, RegorModalSize } from './modal-ref';
import { RegorDialogComponent } from './regor-dialog.component';

type ModalEntry = {
   ref: RegorModalRef;
   cmpRef: ComponentRef<RegorDialogComponent>;
};

export type RegorModalOptions<T> = {
   size?: RegorModalSize;
   /** Set to false when the content manages its own padding (e.g. sticky headers and footers). */
   padded?: boolean;
   /** On phones, makes the bottom sheet a fixed tall height so the content can fill it. */
   fill?: boolean;
   header?: string;
   inputs?: ComponentInputs<T>;
};

/**
 * Self-contained modal manager (replaces ngx-bootstrap `BsModalService`).
 * Each modal is a dynamically-created RegorDialogComponent attached to body, hosting the
 * requested content component. Reproduces the behaviours the app relied on: close-all on
 * router navigation, back-button closes the top modal, and body scroll-lock while open.
 */
@Injectable({ providedIn: 'root' })
export class RegorModalService {
   private readonly appRef = inject(ApplicationRef);
   private readonly envInjector = inject(EnvironmentInjector);
   private readonly router = inject(Router);

   private readonly stack: ModalEntry[] = [];
   private readonly openCount = signal(0);
   public readonly count = this.openCount.asReadonly();

   constructor() {
      // Close everything on navigation (ported from the old wrapper's router subscription).
      this.router.events.subscribe(() => this.closeAll());
      // Back button closes the top-most modal.
      window.addEventListener('popstate', () => this.closeTop());
      // Lock body scroll whenever a modal is open.
      effect(() => {
         document.body.classList.toggle('regor-modal-open', this.openCount() > 0);
      });
   }

   public open<T>(component: Type<T>, options: RegorModalOptions<T> = {}): RegorModalRef<T> {
      const ref = new RegorModalRef<T>((r) => this.remove(r));

      const cmpRef = createComponent(RegorDialogComponent, {
         environmentInjector: this.envInjector,
         elementInjector: Injector.create({
            providers: [{ provide: RegorModalRef, useValue: ref }],
            parent: this.envInjector,
         }),
      });

      this.appRef.attachView(cmpRef.hostView);
      document.body.appendChild(cmpRef.location.nativeElement);

      cmpRef.instance.size = options.size ?? 'md';
      cmpRef.instance.padded = options.padded ?? true;
      cmpRef.instance.fill = options.fill ?? false;
      cmpRef.instance.header = options.header ?? '';
      cmpRef.changeDetectorRef.detectChanges(); // render chrome + resolve contentHost

      ref.content = cmpRef.instance.createContent<T>(component, options.inputs ?? ({} as ComponentInputs<T>));

      this.stack.push({ ref, cmpRef });
      this.openCount.set(this.stack.length);
      return ref;
   }

   public closeTop(): void {
      this.stack[this.stack.length - 1]?.ref.hide();
   }

   public closeAll(): void {
      [...this.stack].forEach((entry) => entry.ref.hide());
   }

   private remove(ref: RegorModalRef): void {
      const index = this.stack.findIndex((entry) => entry.ref === ref);
      if (index === -1) {
         return;
      }
      const [entry] = this.stack.splice(index, 1);
      this.appRef.detachView(entry.cmpRef.hostView);
      entry.cmpRef.destroy();
      this.openCount.set(this.stack.length);
   }
}
