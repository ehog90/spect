import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { activeDisqusBlock } from '@helpers/disqus-block.helper';
import { DisqusBlock } from '@app/types/user.type';

const SEVERITY_PIPS = [1, 2, 3, 4];

/**
 * The commenter's Disqus block in force: its name (Kisblokk … Megablokk) with severity pips, and the time it
 * expires. The indefinite megablokk has no expiry. Renders nothing for no block or an elapsed one.
 */
@Component({
   selector: 'regor-comment-block-chip',
   changeDetection: ChangeDetectionStrategy.OnPush,
   imports: [DatePipe, FaIconComponent],
   template: `
      @if (block(); as block) {
         <span class="chip" [attr.title]="title()">
            <span class="chip-pill" [attr.data-severity]="block.severity">
               <fa-icon class="chip-icon" [icon]="['fas', 'ban']" />
               <span class="chip-label">{{ block.label }}</span>
               <span class="chip-pips" aria-hidden="true">
                  @for (pip of pips; track pip) {
                     <i [class.on]="pip <= block.severity"></i>
                  }
               </span>
            </span>
            @if (block.until; as until) {
               <time class="chip-until" [attr.datetime]="until.toISOString()">
                  eddig: {{ until | date: 'MM.dd. HH:mm' }}
               </time>
            }
         </span>
      }
   `,
   styleUrl: './comment-block-chip.component.scss',
})
export class CommentBlockChipComponent {
   public readonly disqusBlock = input<DisqusBlock | null | undefined>(null);

   protected readonly pips = SEVERITY_PIPS;
   protected readonly block = computed(() => activeDisqusBlock(this.disqusBlock()));
   protected readonly title = computed(() => {
      const block = this.block();
      if (!block) return null;
      const until = block.until
         ? `lejár: ${block.until.toLocaleString('hu-HU', { dateStyle: 'medium', timeStyle: 'short' })}`
         : 'határozatlan ideig';
      return `Disqus blokk: ${block.label} – ${until}`;
   });
}
