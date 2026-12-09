import {
   Directive,
   ElementRef,
   EmbeddedViewRef,
   HostListener,
   inject,
   Input,
   OnDestroy,
   TemplateRef,
   ViewContainerRef,
} from '@angular/core';
import { OverlayHandle, OverlayService } from './overlay.service';
import { OverlayPlacement } from './overlay-position';

/**
 * Self-contained click popover (replaces ngx-bootstrap `[popover]`).
 * Exposed as `regorPopover` so templates can keep `#pop="regorPopover"` and call `pop.hide()`.
 */
@Directive({
   selector: '[regorPopover]',
   exportAs: 'regorPopover',
})
export class RegorPopoverDirective implements OnDestroy {
   private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
   private readonly vcr = inject(ViewContainerRef);
   private readonly overlay = inject(OverlayService);

   @Input('regorPopover') public content: TemplateRef<unknown> | null | undefined;
   @Input() public regorPopoverPlacement: OverlayPlacement = 'left';
   @Input() public regorPopoverClass = '';

   private handle: OverlayHandle | null = null;
   private viewRef: EmbeddedViewRef<unknown> | null = null;
   private documentListener: ((event: Event) => void) | null = null;

   @HostListener('click', ['$event'])
   public toggle(event: Event): void {
      event.stopPropagation();
      if (this.handle) {
         this.hide();
      } else {
         this.show();
      }
   }

   @HostListener('document:keydown.escape')
   public onEscape(): void {
      this.hide();
   }

   public hide(): void {
      this.teardownListener();
      this.viewRef?.destroy();
      this.viewRef = null;
      this.handle?.destroy();
      this.handle = null;
   }

   public ngOnDestroy(): void {
      this.hide();
   }

   private show(): void {
      if (this.handle || !this.content) {
         return;
      }
      const handle = this.overlay.create(`regor-popover ${this.regorPopoverClass}`.trim());
      this.handle = handle;

      this.viewRef = this.vcr.createEmbeddedView(this.content);
      this.viewRef.detectChanges();
      for (const node of this.viewRef.rootNodes) {
         handle.hostEl.appendChild(node);
      }
      handle.position(this.host.nativeElement, this.regorPopoverPlacement);

      // close on outside click (registered next tick so the opening click doesn't close it)
      this.documentListener = (event: Event) => {
         const target = event.target as Node;
         if (!handle.hostEl.contains(target) && !this.host.nativeElement.contains(target)) {
            this.hide();
         }
      };
      setTimeout(() => {
         if (this.documentListener) {
            document.addEventListener('click', this.documentListener, true);
         }
      });
   }

   private teardownListener(): void {
      if (this.documentListener) {
         document.removeEventListener('click', this.documentListener, true);
         this.documentListener = null;
      }
   }
}
