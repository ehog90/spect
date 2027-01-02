import { DatePipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ForumGlyphComponent } from '@components/forum-glyph/forum-glyph.component';
import { DisqusIconComponent } from '@components/icons/disqus-icon/disqus-icon.component';
import { SvgGlyphComponent } from '@components/svg-glyph/svg-glyph.component';
import { ForumColoringDirective } from '@app/directives/forum-coloring.directive';
import { FormatToNowPipe } from '@app/pipes/format-to-now.pipe';
import { Thread } from '@app/types/thread.type';
import { dereferLink, getDiscussionUrl } from '@helpers/string.helper';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { Store } from '@ngxs/store';
import { EssentialDataService } from '@services/data/essential-data.service';
import { LiveDataService } from '@services/live-data.service';
import { GenericState } from '../../../store/generic/generic.state';
import { ThreadActivityHistogramComponent } from '../thread-activity-histogram/thread-activity-histogram.component';

/**
 * The header of the thread pages (details and timeline): title, pills, activity histogram and the links. Until the
 * thread arrives it shows placeholders of the same size. Pages add their own pills (`[threadHeroPills]`) and put
 * anything else, a progress bar for example, at the end of the card.
 */
@Component({
   selector: 'regor-thread-hero',
   templateUrl: './thread-hero.component.html',
   styleUrls: ['./thread-hero.component.scss'],
   imports: [
      DatePipe,
      DisqusIconComponent,
      FaIconComponent,
      ForumColoringDirective,
      ForumGlyphComponent,
      FormatToNowPipe,
      RouterLink,
      SvgGlyphComponent,
      ThreadActivityHistogramComponent,
   ],
})
export class ThreadHeroComponent {
   private readonly essentialData = inject(EssentialDataService);
   private readonly liveData = inject(LiveDataService);
   private readonly externalDereferer = inject(Store).selectSignal(GenericState.getExternalDereferer);

   /** Null while loading. */
   public readonly thread = input.required<Thread | null>();
   /** The page showing the header; the link leads to the other one. */
   public readonly view = input.required<'details' | 'timeline'>();
   /** Replaces the thread's own count, for a page that follows the new comments. */
   public readonly commentCount = input<number | null>(null);
   /** Undefined: no participants pill; null: loading, its place is kept. */
   public readonly participants = input<number | null | undefined>(undefined);
   /** Comments that arrived live during the visit, shown on the live pill. */
   public readonly liveAdded = input(0);

   private readonly forumResource = rxResource({
      params: () => this.thread()?.forumId,
      stream: ({ params }) => this.essentialData.getForumInfo(params),
   });
   public readonly forum = computed(() => (this.forumResource.hasValue() ? this.forumResource.value() : null));

   public readonly isLive = computed(() => this.liveData.liveThreadIds().has(this.thread()?.threadId ?? ''));
   public readonly originalUrl = computed(() => this.outbound(this.thread()?.link));
   public readonly discussionUrl = computed(() => {
      const forum = this.forum();
      const thread = this.thread();
      return forum && thread ? this.outbound(getDiscussionUrl(forum.disqusID, thread.slug)) : null;
   });

   private outbound(link: string | undefined): string | null {
      if (!link) {
         return null;
      }
      return this.externalDereferer() ? dereferLink(link) : link;
   }
}
