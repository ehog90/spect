import { Component, input, output } from '@angular/core';
import { WatchedForum } from '@app/types/forum.type';
import { ForumColoringDirective } from '@app/directives/forum-coloring.directive';
import { ForumGlyphComponent } from '../forum-glyph/forum-glyph.component';

@Component({
   selector: 'regor-forum-toggle',
   template: `
      <button
         type="button"
         class="forum-toggle"
         [class.forum-toggle-active]="active()"
         [attr.aria-pressed]="active()"
         regorForumColoring
         [bgColor]="forum().visualData.backgroundColor"
         [fgColor]="forum().visualData.foregroundColor"
         (click)="toggled.emit()"
      >
         <regor-forum-glyph [forumId]="forum().disqusID" [showFallback]="false" />
         <span class="forum-toggle-name">{{ forum().name }}</span>
         <span class="forum-toggle-check" aria-hidden="true">
            <svg viewBox="0 0 16 16" width="10" height="10">
               <path d="M3 8.5l3.2 3.2L13 4.8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
         </span>
      </button>
   `,
   styleUrls: ['./forum-toggle.component.scss'],
   imports: [ForumColoringDirective, ForumGlyphComponent],
})
export class ForumToggleComponent {
   public readonly active = input(false);
   public readonly forum = input.required<WatchedForum>();

   public readonly toggled = output<void>();
}
