import { Component, computed, input } from '@angular/core';
import { SavedSearchQuery } from '@app/types/search.type';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';

import { ForumBadgeComponent } from '../../forum-badge/forum-badge.component';
import { UserBadgeComponent } from '../../user-badge/user-badge.component';

const COLLAPSED_TEXTS = 2;
const COLLAPSED_BADGES = 3;

/**
 * What a saved search looks for: its texts, users and forums. Collapsed it is a fixed set of single-line rows, so cards
 * of different searches keep a steady rhythm and the badges loading in do not move anything; expanded it shows
 * everything and wraps.
 */
@Component({
   selector: 'regor-saved-search-summary',
   template: `
      @let q = query();
      <div class="sss" [class.sss-expanded]="expanded()">
         @if (q.texts.length > 0) {
            <div class="sss-row">
               <fa-icon class="sss-icon" [icon]="['fas', 'quote-left']" />
               @for (text of visibleTexts(); track $index) {
                  @if (!$first) {
                     <span class="sss-op">{{ q.op === 'AND' ? 'és' : 'vagy' }}</span>
                  }
                  <span class="sss-text" [title]="text">{{ collapse(text) }}</span>
               }
               @if (hiddenTexts() > 0) {
                  <span class="sss-more">+{{ hiddenTexts() }}</span>
               }
            </div>
         }
         @if (q.userIds.length > 0) {
            <div class="sss-row">
               <fa-icon class="sss-icon" [icon]="['fas', 'user']" />
               @for (userId of visibleUsers(); track userId) {
                  <regor-user-badge [userId]="userId" [removeEnabled]="false" />
               }
               @if (hiddenUsers() > 0) {
                  <span class="sss-more">+{{ hiddenUsers() }}</span>
               }
            </div>
         }
         @if (q.forumIds.length > 0) {
            <div class="sss-row">
               <fa-icon class="sss-icon" [icon]="['fas', 'globe']" />
               @for (forumId of visibleForums(); track forumId) {
                  <regor-forum-badge [forumId]="forumId" [hideActions]="true" />
               }
               @if (hiddenForums() > 0) {
                  <span class="sss-more">+{{ hiddenForums() }}</span>
               }
            </div>
         }
      </div>
   `,
   styleUrls: ['./saved-search-summary.component.scss'],
   imports: [FaIconComponent, ForumBadgeComponent, UserBadgeComponent],
})
export class SavedSearchSummaryComponent {
   public readonly query = input.required<SavedSearchQuery>();
   public readonly expanded = input(false);

   public readonly visibleTexts = computed(() => this.take(this.query().texts, COLLAPSED_TEXTS));
   public readonly hiddenTexts = computed(() => this.query().texts.length - this.visibleTexts().length);
   public readonly visibleUsers = computed(() => this.take(this.query().userIds, COLLAPSED_BADGES));
   public readonly hiddenUsers = computed(() => this.query().userIds.length - this.visibleUsers().length);
   public readonly visibleForums = computed(() => this.take(this.query().forumIds, COLLAPSED_BADGES));
   public readonly hiddenForums = computed(() => this.query().forumIds.length - this.visibleForums().length);

   /** Multi-line texts (such as the vertical "É S Z") read as one line. */
   public collapse(text: string): string {
      return text.replace(/\s+/g, ' ').trim();
   }

   private take<T>(items: T[], collapsedCount: number): T[] {
      return this.expanded() ? items : items.slice(0, collapsedCount);
   }
}
