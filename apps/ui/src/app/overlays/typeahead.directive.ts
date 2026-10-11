import {
   Directive,
   ElementRef,
   EmbeddedViewRef,
   EventEmitter,
   HostListener,
   inject,
   Input,
   OnDestroy,
   Output,
   TemplateRef,
   ViewContainerRef,
} from '@angular/core';
import { Observable, Subject, Subscription } from 'rxjs';
import { debounceTime, switchMap, take } from 'rxjs/operators';
import { OverlayHandle, OverlayService } from './overlay.service';

type SearchFn<T> = (term: string) => Observable<T[]>;

/**
 * Self-contained async typeahead (replaces ngx-bootstrap `[typeahead]`).
 * Attach to a text `<input>`. Supply a `search` function and an item template; the directive
 * debounces input, renders a body-attached results panel, supports keyboard navigation, and
 * emits the selected item. Mirrors the subset of the ngx API this app used.
 */
@Directive({
   selector: '[regorTypeahead]',
   exportAs: 'regorTypeahead',
})
export class RegorTypeaheadDirective<T = unknown> implements OnDestroy {
   private readonly host = inject<ElementRef<HTMLInputElement>>(ElementRef);
   private readonly vcr = inject(ViewContainerRef);
   private readonly overlay = inject(OverlayService);

   @Input('regorTypeahead') public searchFn!: SearchFn<T>;
   @Input() public typeaheadItemTemplate!: TemplateRef<{ item: T; $implicit: T; index: number }>;
   @Input() public typeaheadOptionsLimit = 10;
   @Input() public typeaheadWaitMs = 300;

   @Output() public typeaheadLoading = new EventEmitter<boolean>();
   @Output() public typeaheadNoResults = new EventEmitter<boolean>();
   @Output() public typeaheadOnSelect = new EventEmitter<T>();

   private readonly term$ = new Subject<string>();
   private readonly termSub: Subscription;

   private handle: OverlayHandle | null = null;
   private itemViews: EmbeddedViewRef<unknown>[] = [];
   private results: T[] = [];
   private activeIndex = 0;

   constructor() {
      this.termSub = this.term$
         .pipe(
            debounceTime(this.typeaheadWaitMs),
            switchMap((term) => {
               if (!term || !this.searchFn) {
                  this.typeaheadLoading.emit(false);
                  return [];
               }
               this.typeaheadLoading.emit(true);
               return this.searchFn(term).pipe(take(1));
            }),
         )
         .subscribe((items) => {
            this.typeaheadLoading.emit(false);
            this.render((items ?? []).slice(0, this.typeaheadOptionsLimit));
         });
   }

   @HostListener('input')
   public onInput(): void {
      this.term$.next(this.host.nativeElement.value.trim());
   }

   @HostListener('keydown', ['$event'])
   public onKeydown(event: KeyboardEvent): void {
      if (!this.handle) {
         return;
      }
      switch (event.key) {
         case 'ArrowDown':
            event.preventDefault();
            this.move(1);
            break;
         case 'ArrowUp':
            event.preventDefault();
            this.move(-1);
            break;
         case 'Enter':
            event.preventDefault();
            this.select(this.activeIndex);
            break;
         case 'Escape':
            this.close();
            break;
      }
   }

   @HostListener('blur')
   public onBlur(): void {
      // delay so a click on an item is registered before teardown
      setTimeout(() => this.close(), 150);
   }

   public ngOnDestroy(): void {
      this.termSub.unsubscribe();
      this.close();
   }

   private render(items: T[]): void {
      this.close();
      this.results = items;
      if (items.length === 0) {
         this.typeaheadNoResults.emit(true);
         return;
      }
      this.typeaheadNoResults.emit(false);

      const handle = this.overlay.create('regor-typeahead');
      this.handle = handle;
      handle.hostEl.style.width = `${this.host.nativeElement.offsetWidth}px`;

      items.forEach((item, index) => {
         const row = document.createElement('div');
         row.className = 'regor-typeahead__item';
         const view = this.vcr.createEmbeddedView(this.typeaheadItemTemplate, {
            item,
            $implicit: item,
            index,
         });
         view.detectChanges();
         for (const node of view.rootNodes) {
            row.appendChild(node);
         }
         row.addEventListener('mousedown', (e) => {
            e.preventDefault(); // keep input focus; avoid blur-close before select
            this.select(index);
         });
         row.addEventListener('mouseenter', () => this.setActive(index));
         this.itemViews.push(view);
         handle.hostEl.appendChild(row);
      });

      this.activeIndex = 0;
      this.updateActiveClass();
      handle.position(this.host.nativeElement, 'bottom', 6);
   }

   private move(delta: number): void {
      const next = (this.activeIndex + delta + this.results.length) % this.results.length;
      this.setActive(next);
   }

   private setActive(index: number): void {
      this.activeIndex = index;
      this.updateActiveClass();
   }

   private updateActiveClass(): void {
      if (!this.handle) {
         return;
      }
      const rows = this.handle.hostEl.querySelectorAll('.regor-typeahead__item');
      rows.forEach((row, i) => row.classList.toggle('active', i === this.activeIndex));
   }

   private select(index: number): void {
      const item = this.results[index];
      if (item === undefined) {
         return;
      }
      this.typeaheadOnSelect.emit(item);
      this.close();
   }

   private close(): void {
      for (const view of this.itemViews) {
         view.destroy();
      }
      this.itemViews = [];
      this.handle?.destroy();
      this.handle = null;
      this.results = [];
   }
}
