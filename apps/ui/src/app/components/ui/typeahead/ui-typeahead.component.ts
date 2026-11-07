import { CdkConnectedOverlay, CdkOverlayOrigin, ConnectedPosition } from '@angular/cdk/overlay';
import { NgTemplateOutlet } from '@angular/common';
import {
   Component,
   ElementRef,
   TemplateRef,
   ViewEncapsulation,
   computed,
   effect,
   input,
   model,
   output,
   signal,
   untracked,
   viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { IconProp } from '@fortawesome/fontawesome-svg-core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { EMPTY, Observable, Subject, concat, defer, of, timer } from 'rxjs';
import { catchError, switchMap, tap } from 'rxjs/operators';

export type UiTypeaheadItemContext<T> = {
   $implicit: T;
   item: T;
   index: number;
};

let nextId = 0;

/**
 * Common async typeahead: a pill-shaped search box with a leading status icon, an optional
 * action slot (projected content) and a CDK-overlay results panel.
 *
 * The panel starts under the leading icon and, by default, is exactly as wide as
 * "icon + input" (the action buttons are not included). Override with `panelWidth`.
 * Item rows are rendered with the supplied `itemTemplate` (context: `item` / `$implicit`, `index`);
 * use the `.ui-typeahead-match*` classes inside it to get ellipsis-aware rows.
 */
@Component({
   selector: 'regor-ui-typeahead',
   template: `
      <div class="ui-typeahead" cdkOverlayOrigin #origin="cdkOverlayOrigin" #pill>
         <span class="ui-typeahead__leading" #leading>
            @if (loading()) {
               <fa-icon [icon]="['fas', 'spinner']" animation="spin" />
            } @else if (noResults()) {
               <fa-icon [icon]="['fas', 'frown']" />
            } @else {
               <fa-icon [icon]="icon()" />
            }
         </span>
         <input
            #field
            type="search"
            class="ui-typeahead__input"
            role="combobox"
            autocomplete="off"
            aria-autocomplete="list"
            [attr.aria-expanded]="open()"
            [attr.aria-controls]="listId"
            [attr.aria-activedescendant]="open() ? optionId(activeIndex()) : null"
            [value]="keyword()"
            [placeholder]="placeholder()"
            (input)="onInput(field.value)"
            (keydown)="onKeydown($event)"
            (focus)="onFocus()"
            (blur)="onBlur()"
         />
         <ng-content />
         @if (keyword()) {
            <button type="button" class="ui-typeahead__action" (click)="clear()" aria-label="Törlés">
               <fa-icon [icon]="['fas', 'times']" />
            </button>
         }
      </div>

      <ng-template
         cdkConnectedOverlay
         [cdkConnectedOverlayOrigin]="origin"
         [cdkConnectedOverlayOpen]="open()"
         [cdkConnectedOverlayPositions]="positions()"
         [cdkConnectedOverlayWidth]="width()"
         [cdkConnectedOverlayPush]="true"
         [cdkConnectedOverlayViewportMargin]="8"
         (detach)="open.set(false)"
      >
         <div class="ui-typeahead-panel" role="listbox" [id]="listId">
            @for (item of results(); track $index) {
               <div
                  class="ui-typeahead-option"
                  role="option"
                  [id]="optionId($index)"
                  [class.active]="$index === activeIndex()"
                  [attr.aria-selected]="$index === activeIndex()"
                  (mousedown)="onOptionMouseDown($event, $index)"
                  (mouseenter)="activeIndex.set($index)"
               >
                  <ng-container
                     *ngTemplateOutlet="
                        itemTemplate();
                        context: { $implicit: item, item: item, index: $index }
                     "
                  />
               </div>
            }
         </div>
      </ng-template>
   `,
   styleUrls: ['./ui-typeahead.component.scss'],
   encapsulation: ViewEncapsulation.None,
   host: { class: 'ui-typeahead-host' },
   imports: [CdkConnectedOverlay, CdkOverlayOrigin, FaIconComponent, NgTemplateOutlet],
})
export class UiTypeaheadComponent<T = unknown> {
   private readonly pill = viewChild.required<ElementRef<HTMLElement>>('pill');
   private readonly leading = viewChild.required<ElementRef<HTMLElement>>('leading');
   private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
   private readonly term$ = new Subject<string>();
   private readonly anchor = signal({ offsetX: 0, width: 0 });
   private focused = false;

   // #region Properties

   public readonly clearOnSelect = input(true);
   public readonly debounceMs = input(300);
   public readonly icon = input<IconProp>(['fas', 'search']);
   public readonly itemTemplate = input.required<TemplateRef<UiTypeaheadItemContext<T>>>();
   public readonly limit = input(10);
   /** `null` = icon + input width; a number is px, a string any CSS length. */
   public readonly panelWidth = input<number | string | null>(null);
   public readonly placeholder = input('Keresés');
   public readonly search = input.required<(term: string) => Observable<T[]>>();
   public readonly showPanel = input(true);

   public readonly keyword = model('');
   public readonly selected = output<T>();
   public readonly resultsChanged = output<T[] | null>();
   /** Emits whenever a search starts or ends (including being replaced by a newer one). */
   public readonly loadingChange = output<boolean>();

   public readonly activeIndex = signal(0);
   public readonly loading = signal(false);
   public readonly noResults = signal(false);
   public readonly open = signal(false);
   public readonly results = signal<T[]>([]);

   public readonly listId = `regor-typeahead-${nextId++}`;

   public readonly positions = computed<ConnectedPosition[]>(() => {
      const offsetX = this.anchor().offsetX;
      return [
         { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetX, offsetY: 6 },
         { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetX, offsetY: -6 },
      ];
   });
   public readonly width = computed(() => this.panelWidth() ?? this.anchor().width);

   // #endregion Properties

   constructor() {
      this.term$
         .pipe(
            // Switching on every keystroke (not only after the debounce) aborts the search in flight immediately.
            switchMap((term) => {
               if (!term) {
                  return of(null);
               }
               return timer(this.debounceMs()).pipe(
                  switchMap(() => {
                     this.loading.set(true);
                     this.noResults.set(false);
                     let received = false;
                     // Each emission is the full result list so far, so streamed searches fill the panel progressively.
                     // Loading ends only when the search completes (or a newer term replaces it).
                     return concat(
                        this.search()(term).pipe(
                           tap(() => (received = true)),
                           catchError(() => of([] as T[])),
                        ),
                        defer(() => {
                           this.loading.set(false);
                           return received ? EMPTY : of([] as T[]);
                        }),
                     );
                  }),
               );
            }),
            takeUntilDestroyed(),
         )
         .subscribe((items) => {
            if (items === null) {
               this.loading.set(false);
               this.reset();
               this.resultsChanged.emit(null);
               return;
            }
            const visible = items.slice(0, this.limit());
            this.showResults(visible);
            this.resultsChanged.emit(visible);
         });

      effect(() => this.loadingChange.emit(this.loading()));

      // A different limit changes what the search returns, so run the current term again.
      let firstLimit = true;
      effect(() => {
         this.limit();
         if (firstLimit) {
            firstLimit = false;
            return;
         }
         untracked(() => {
            const term = this.keyword().trim();
            if (term) {
               this.term$.next(term);
            }
         });
      });
   }

   // #region Public Methods

   public optionId(index: number): string {
      return `${this.listId}-${index}`;
   }

   public onInput(value: string): void {
      this.keyword.set(value);
      this.term$.next(value.trim());
   }

   public onFocus(): void {
      this.focused = true;
      if (this.keyword() && this.results().length > 0) {
         this.openPanel();
      }
   }

   public onBlur(): void {
      this.focused = false;
      this.open.set(false);
   }

   public onKeydown(event: KeyboardEvent): void {
      const count = this.results().length;
      switch (event.key) {
         case 'ArrowDown':
         case 'ArrowUp':
            if (count === 0) {
               return;
            }
            event.preventDefault();
            if (!this.open()) {
               this.openPanel();
               return;
            }
            this.setActive((this.activeIndex() + (event.key === 'ArrowDown' ? 1 : -1) + count) % count);
            break;
         case 'Enter':
            if (this.open()) {
               event.preventDefault();
               this.select(this.activeIndex());
            }
            break;
         case 'Escape':
            this.open.set(false);
            break;
      }
   }

   public onOptionMouseDown(event: MouseEvent, index: number): void {
      // keep the input focused so the blur handler doesn't tear the panel down first
      event.preventDefault();
      this.select(index);
   }

   public clear(): void {
      this.keyword.set('');
      this.term$.next('');
      this.field().nativeElement.focus();
   }

   // #endregion Public Methods

   // #region Private Methods

   private select(index: number): void {
      const item = this.results()[index];
      if (item === undefined) {
         return;
      }
      this.selected.emit(item);
      if (this.clearOnSelect()) {
         this.keyword.set('');
      }
      this.term$.next('');
      this.reset();
   }

   private reset(): void {
      this.results.set([]);
      this.noResults.set(false);
      this.open.set(false);
   }

   private showResults(items: T[]): void {
      this.results.set(items);
      this.noResults.set(items.length === 0);
      this.activeIndex.set(0);
      if (items.length > 0 && this.focused) {
         this.openPanel();
      } else {
         this.open.set(false);
      }
   }

   private openPanel(): void {
      if (!this.showPanel()) {
         return;
      }
      const pill = this.pill().nativeElement.getBoundingClientRect();
      const leading = this.leading().nativeElement.getBoundingClientRect();
      const input = this.field().nativeElement.getBoundingClientRect();
      this.anchor.set({ offsetX: leading.left - pill.left, width: input.right - leading.left });
      this.open.set(true);
   }

   private setActive(index: number): void {
      this.activeIndex.set(index);
      document.getElementById(this.optionId(index))?.scrollIntoView({ block: 'nearest' });
   }

   // #endregion Private Methods
}
