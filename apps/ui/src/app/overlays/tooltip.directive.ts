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
 * Self-contained tooltip (replaces ngx-bootstrap `[tooltip]`/`[tooltipHtml]`).
 * Accepts a string or a TemplateRef. Renders a body-attached overlay so it is never clipped
 * by scroll/overflow/transform ancestors (the bug that broke the old tooltip alignment).
 */
@Directive({
   selector: '[regorTooltip]',
   exportAs: 'regorTooltip',
})
export class RegorTooltipDirective implements OnDestroy {
   private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
   private readonly vcr = inject(ViewContainerRef);
   private readonly overlay = inject(OverlayService);

   @Input('regorTooltip') public content: string | TemplateRef<unknown> | null | undefined;
   @Input() public regorTooltipPlacement: OverlayPlacement = 'top';
   /** extra class on the tooltip host (ngx `containerClass` equivalent) */
   @Input() public regorTooltipClass = '';

   private handle: OverlayHandle | null = null;
   private viewRef: EmbeddedViewRef<unknown> | null = null;
   private showTimer: ReturnType<typeof setTimeout> | null = null;

   @HostListener('mouseenter')
   @HostListener('focus')
   public onEnter(): void {
      if (this.handle || this.showTimer) {
         return;
      }
      this.showTimer = setTimeout(() => {
         this.showTimer = null;
         this.show();
      }, 120);
   }

   @HostListener('mouseleave')
   @HostListener('blur')
   @HostListener('click')
   public onLeave(): void {
      this.hide();
   }

   public ngOnDestroy(): void {
      this.hide();
   }

   private show(): void {
      if (this.handle || !this.content) {
         return;
      }
      const handle = this.overlay.create(`regor-tooltip ${this.regorTooltipClass}`.trim());
      this.handle = handle;

      if (this.content instanceof TemplateRef) {
         this.viewRef = this.vcr.createEmbeddedView(this.content);
         this.viewRef.detectChanges();
         for (const node of this.viewRef.rootNodes) {
            handle.hostEl.appendChild(node);
         }
      } else {
         const inner = document.createElement('div');
         inner.className = 'regor-tooltip__inner';
         inner.textContent = this.content;
         handle.hostEl.appendChild(inner);
      }

      handle.position(this.host.nativeElement, this.regorTooltipPlacement);
   }

   private hide(): void {
      if (this.showTimer) {
         clearTimeout(this.showTimer);
         this.showTimer = null;
      }
      this.viewRef?.destroy();
      this.viewRef = null;
      this.handle?.destroy();
      this.handle = null;
   }
}
