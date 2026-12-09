import { Component, computed, input } from '@angular/core';
import { WatchedForum } from '@app/types/forum.type';
import { SafeHtmlPipe } from '@pipes/safe-html.pipe';

/**
 * A forum rendered like a comment card: the same glass surface in the forum's own colours,
 * with a header (glyph, name), an optional body (`[wfc-body]`) and a footer (default slot).
 */
@Component({
   selector: 'regor-watched-forum-card',
   template: `
      <article
         class="wfc"
         [style.--wfc-bg]="forum().visualData.backgroundColor"
         [style.--wfc-fg]="forum().visualData.foregroundColor"
         [style.--wfc-fg-rgb]="foregroundRgb()"
      >
         <div class="wfc-header">
            <h5 class="wfc-title" [class.strike]="forum().deactivated">
               @if (forum().visualData.icon) {
                  <span class="wfc-glyph" aria-hidden="true">
                     <svg [innerHTML]="forum().visualData.icon | safeHtml"></svg>
                  </span>
               } @else {
                  <span class="wfc-abbr" aria-hidden="true">{{ abbr() }}</span>
               }
               <span class="wfc-name">{{ forum().name || forum().disqusID || 'Új fórum' }}</span>
            </h5>
            <span class="wfc-id">{{ forum().disqusID }}</span>
         </div>
         <div class="wfc-body"><ng-content select="[wfc-body]" /></div>
         <div class="wfc-footer"><ng-content /></div>
      </article>
   `,
   styleUrls: ['./watched-forum-card.component.scss'],
   imports: [SafeHtmlPipe],
})
export class WatchedForumCardComponent {
   // #region Properties (3)

   public readonly forum = input.required<WatchedForum>();
   public readonly abbr = computed(() => {
      const forum = this.forum();
      return (forum.name || forum.disqusID || '--').substring(0, 2);
   });
   // Lets projected buttons, toggles and badges (themed from --bs-primary-rgb) follow the forum colour.
   public readonly foregroundRgb = computed(() => {
      const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(
         this.forum().visualData.foregroundColor ?? '',
      );
      return match
         ? match
              .slice(1)
              .map((channel) => parseInt(channel, 16))
              .join(', ')
         : null;
   });

   // #endregion Properties (3)
}
