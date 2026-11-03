import {
   Component,
   ElementRef,
   QueryList,
   ViewChildren,
   input,
   model,
   ChangeDetectionStrategy,
} from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { IconProp } from '@fortawesome/fontawesome-svg-core';

export interface UiSegmentedOption {
   // #region Properties (3)

   id: string;
   label: string;
   icon?: IconProp;

   // #endregion Properties (3)
}

@Component({
   selector: 'regor-ui-segmented',
   template: `
      <div class="ui-segmented" role="radiogroup" [attr.aria-label]="ariaLabel()">
         @for (option of options(); track option.id; let i = $index) {
            <button
               #btn
               type="button"
               class="ui-segmented-btn"
               role="radio"
               [attr.aria-checked]="selected() === option.id"
               [attr.tabindex]="selected() === option.id ? 0 : -1"
               [class.active]="selected() === option.id"
               [disabled]="disabled()"
               (click)="choose(option.id)"
               (keydown)="onKeydown($event, i)"
            >
               @if (option.icon) {
                  <fa-icon [icon]="option.icon" />
               }
               <span>{{ option.label }}</span>
            </button>
         }
      </div>
   `,
   styleUrls: ['./ui-segmented.component.scss'],
   changeDetection: ChangeDetectionStrategy.Eager,
   imports: [FaIconComponent],
})
export class UiSegmentedComponent {
   // #region Properties (4)

   public readonly ariaLabel = input<string>();
   public readonly disabled = input(false);
   public readonly options = input.required<UiSegmentedOption[]>();
   public readonly selected = model.required<string>();

   @ViewChildren('btn') private btnRefs!: QueryList<ElementRef<HTMLButtonElement>>;

   // #endregion Properties (4)

   // #region Public Methods (2)

   public choose(id: string) {
      if (!this.disabled() && this.selected() !== id) {
         this.selected.set(id);
      }
   }

   public onKeydown(event: KeyboardEvent, currentIndex: number) {
      const opts = this.options();
      if (this.disabled() || opts.length === 0) return;

      let nextIdx = -1;
      switch (event.key) {
         case 'ArrowRight':
         case 'ArrowDown':
            event.preventDefault();
            nextIdx = (currentIndex + 1) % opts.length;
            break;
         case 'ArrowLeft':
         case 'ArrowUp':
            event.preventDefault();
            nextIdx = (currentIndex - 1 + opts.length) % opts.length;
            break;
         case 'Home':
            event.preventDefault();
            nextIdx = 0;
            break;
         case 'End':
            event.preventDefault();
            nextIdx = opts.length - 1;
            break;
      }

      if (nextIdx >= 0) {
         this.selected.set(opts[nextIdx].id);
         setTimeout(() => this.btnRefs.toArray()[nextIdx]?.nativeElement.focus(), 0);
      }
   }

   // #endregion Public Methods (2)
}
