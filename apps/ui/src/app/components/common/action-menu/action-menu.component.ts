import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { ConnectedPosition } from '@angular/cdk/overlay';
import { Component, computed, input } from '@angular/core';
import { ActionMenuSection } from '@app/types/menu.type';
import { VisualData } from '@app/types/forum.type';
import { DisqusIconComponent } from '@components/icons/disqus-icon/disqus-icon.component';
import { SpeechIconComponent } from '@components/icons/speech-icon/speech-icon.component';
import { SvgGlyphComponent } from '@components/svg-glyph/svg-glyph.component';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';

const DEFAULT_MENU_BG = '#1c1f27';
const DEFAULT_MENU_FG = '#ffffff';

/** Below the trigger and right-aligned, flipping up or to the left when there is no room. */
const POSITIONS: ConnectedPosition[] = [
   { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 6 },
   { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -6 },
   { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 6 },
   { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -6 },
];

/** A `⋯` pill, with the projected content before it, that opens a compact grid of actions in forum colours. */
@Component({
   selector: 'regor-action-menu',
   template: `
      <button
         class="actions-trigger"
         type="button"
         [attr.aria-label]="label()"
         [cdkMenuTriggerFor]="menu"
         [cdkMenuPosition]="positions"
      >
         <ng-content />
         <fa-icon class="trigger-icon" [icon]="['fas', 'ellipsis']" />
      </button>

      <ng-template #menu>
         <div class="actions-menu" cdkMenu [style.--menu-bg]="colors().bg" [style.--menu-fg]="colors().fg">
            @for (section of sections(); track section.title) {
               <div class="menu-section">
                  @if (section.title) {
                     <span class="menu-title" aria-hidden="true">{{ section.title }}</span>
                  }
                  <div class="menu-grid">
                     @for (item of section.items; track item.label) {
                        <button class="menu-item" type="button" cdkMenuItem (cdkMenuItemTriggered)="item.run()">
                           @switch (item.glyph) {
                              @case ('disqus') {
                                 <regor-svg-glyph class="menu-icon"><regor-disqus-icon /></regor-svg-glyph>
                              }
                              @case ('speech') {
                                 <regor-svg-glyph class="menu-icon"><regor-speech-icon /></regor-svg-glyph>
                              }
                              @default {
                                 <fa-icon class="menu-icon" [icon]="['fas', item.icon!]" />
                              }
                           }
                           <span class="menu-label">{{ item.label }}</span>
                        </button>
                     }
                  </div>
               </div>
            }
         </div>
      </ng-template>
   `,
   styleUrls: ['./action-menu.component.scss'],
   imports: [
      CdkMenu,
      CdkMenuItem,
      CdkMenuTrigger,
      DisqusIconComponent,
      FaIconComponent,
      SpeechIconComponent,
      SvgGlyphComponent,
   ],
   host: { '[class.compact]': 'compact()' },
})
export class ActionMenuComponent {
   public readonly sections = input.required<ActionMenuSection[]>();
   /** Forum colours of the menu; a neutral dark when absent. */
   public readonly visualData = input<VisualData | null | undefined>(null);
   /** A small borderless trigger, for a row of chips. */
   public readonly compact = input(false);
   public readonly label = input('Műveletek');

   public readonly positions = POSITIONS;
   public readonly colors = computed(() => {
      const { backgroundColor, foregroundColor } = this.visualData() ?? {};
      return {
         bg: backgroundColor && backgroundColor !== 'initial' ? backgroundColor : DEFAULT_MENU_BG,
         fg: foregroundColor && foregroundColor !== 'initial' ? foregroundColor : DEFAULT_MENU_FG,
      };
   });
}
