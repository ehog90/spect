import { Component, input } from '@angular/core';
import { VisualData } from '@app/types/forum.type';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { ForumColoringDirective } from '../../../directives/forum-coloring.directive';
import { UserAvatarComponent } from '../../user-avatar/user-avatar.component';

/** Expanded voter list of a comment: one glass group of avatars per vote direction. */
@Component({
   selector: 'regor-comment-votes',
   template: `
      @if (upvoters().length > 0) {
         <section class="vote-group">
            <div class="votes-label" regorForumColoring [visualDataInverse]="visualData()">
               <fa-icon [icon]="['fas', 'thumbs-up']" />
               <span>Upvote-ok</span>
               <span class="vote-count">{{ upvoters().length }}</span>
            </div>
            <div class="votes-avatars">
               @for (userId of upvoters(); track userId) {
                  <regor-user-avatar [visualData]="visualData()" [userId]="userId" />
               }
            </div>
         </section>
      }
      @if (downvoters().length > 0) {
         <section class="vote-group vote-group-downvotes">
            <div class="votes-label" regorForumColoring [visualDataInverse]="visualData()">
               <fa-icon [icon]="['fas', 'thumbs-down']" />
               <span>Downvote-ok</span>
               <span class="vote-count">{{ downvoters().length }}</span>
            </div>
            <div class="votes-avatars">
               @for (userId of downvoters(); track userId) {
                  <regor-user-avatar [visualData]="visualData()" [userId]="userId" />
               }
            </div>
         </section>
      }
   `,
   styleUrls: ['./comment-votes.component.scss'],
   imports: [FaIconComponent, ForumColoringDirective, UserAvatarComponent],
})
export class CommentVotesComponent {
   public readonly upvoters = input<string[]>([]);
   public readonly downvoters = input<string[]>([]);
   public readonly visualData = input<VisualData | null>(null);
}
