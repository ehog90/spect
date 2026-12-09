import { Directive, ElementRef, effect, inject, input } from '@angular/core';
import { Virtualizer } from '@tanstack/virtual-core';

/**
 * Registers the host element with a window virtualizer so its real height is measured
 * (rows have variable height). The `data-index` attribute is what the virtualizer reads back.
 */
@Directive({
   selector: '[regorVirtualRow]',
})
export class VirtualRowDirective {
   private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);

   public readonly index = input.required<number>();
   public readonly virtualizer = input<Virtualizer<HTMLElement, Element> | null>(null, {
      alias: 'regorVirtualRowOf',
   });

   constructor() {
      effect(() => {
         const virtualizer = this.virtualizer();
         const index = this.index();
         const node = this.element.nativeElement;
         node.setAttribute('data-index', String(index));
         virtualizer?.measureElement(node);
      });
   }
}
