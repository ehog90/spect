import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { LastActiveThreadsBlock } from '@app/types/chat.type';
import { FormatToNowPipe } from '@app/pipes/format-to-now.pipe';
import { EssentialDataService } from '@services/data/essential-data.service';
import { ThreadDataService } from '@services/data/thread-data.service';
import { ForumGlyphComponent } from '../../../forum-glyph/forum-glyph.component';
import { ChatBlockBase } from '../../shared/chat-block/chat-block-base';
import { ChatBlockComponent } from '../../shared/chat-block/chat-block.component';
import {
   ChatBlockCompactDirective,
   ChatBlockFullDirective,
} from '../../shared/chat-block/chat-block-views.directive';

/** Threads in the condensed view. */
const COMPACT_THREADS = 3;

/**
 * A `lastActiveThreads` block: the threads of the last hours (`GET /api/threads`), in the endpoint's own order.
 * The window is relative to now, so it can be loaded again. Titles wrap to two lines instead of being cut short,
 * so they stay readable on phones.
 */
@Component({
   selector: 'regor-chat-last-active-threads',
   template: `
      <regor-chat-block
         [ctx]="ctx()"
         kind="Legutóbb aktív szálak"
         [subtitle]="subtitle()"
         icon="fire"
         [loading]="threads.isLoading()"
         ariaLabel="Legutóbb aktív szálak"
      >
         <ng-template chatBlockFull>
            <div class="crc-body">
               @if (threads.hasValue()) {
                  @if (list().length > 0) {
                     <ol class="lat-list" role="list" aria-label="Szálak">
                        @for (thread of list(); track thread.threadId) {
                           <li>
                              <a
                                 class="crc-tile lat-tile"
                                 [routerLink]="['/thread-view']"
                                 [queryParams]="{ threadId: thread.threadId }"
                              >
                                 <span class="lat-glyph" aria-hidden="true">
                                    <regor-forum-glyph [forumId]="thread.forumId" />
                                 </span>
                                 <span class="lat-text">
                                    <span class="lat-title">{{ thread.cleanTitle || thread.title }}</span>
                                    <span class="lat-sub">
                                       <span class="lat-forum">{{ forumName()(thread.forumId) }}</span>
                                       <span aria-hidden="true">·</span>
                                       <span title="Létrehozva">{{ thread.created | formatToNow }}</span>
                                    </span>
                                 </span>
                                 @if (thread.commentCount > 0) {
                                    <span class="crc-meta">
                                       <span class="crc-count" [title]="thread.commentCount + ' komment'"
                                          ><fa-icon [icon]="['fas', 'comments']" />{{
                                             thread.commentCount
                                          }}</span
                                       >
                                    </span>
                                 }
                              </a>
                           </li>
                        }
                     </ol>
                  } @else {
                     <p class="crc-empty"><fa-icon [icon]="['fas', 'box-open']" />Nincs találat.</p>
                  }
               } @else if (threads.error()) {
                  <p class="crc-error">
                     <fa-icon [icon]="['fas', 'triangle-exclamation']" />Nem sikerült betölteni a szálakat.
                     <button type="button" (click)="ctx().refresh()">Újra</button>
                  </p>
               } @else {
                  <div class="crc-skeletons" aria-hidden="true">
                     <div class="crc-skeleton"></div>
                     <div class="crc-skeleton"></div>
                     <div class="crc-skeleton"></div>
                  </div>
               }
            </div>
         </ng-template>
         <ng-template chatBlockCompact>
            @if (threads.hasValue()) {
               @if (list().length > 0) {
                  <ol class="lat-mini" role="list" aria-label="Szálak">
                     @for (thread of list().slice(0, compactCount); track thread.threadId) {
                        <li>
                           <a
                              class="lat-mini-row"
                              [routerLink]="['/thread-view']"
                              [queryParams]="{ threadId: thread.threadId }"
                           >
                              <regor-forum-glyph class="lat-mini-glyph" [forumId]="thread.forumId" />
                              <span class="lat-mini-title">{{ thread.cleanTitle || thread.title }}</span>
                              @if (thread.commentCount > 0) {
                                 <span class="crc-count" [title]="thread.commentCount + ' komment'"
                                    ><fa-icon [icon]="['fas', 'comments']" />{{ thread.commentCount }}</span
                                 >
                              }
                           </a>
                        </li>
                     }
                  </ol>
                  @if (list().length > compactCount) {
                     <p class="crc-mini-note lat-mini-more">még {{ list().length - compactCount }} szál</p>
                  }
               } @else {
                  <p class="crc-empty"><fa-icon [icon]="['fas', 'box-open']" />Nincs találat.</p>
               }
            } @else if (threads.error()) {
               <p class="crc-error">
                  <fa-icon [icon]="['fas', 'triangle-exclamation']" />Nem sikerült betölteni a szálakat.
                  <button type="button" (click)="ctx().refresh()">Újra</button>
               </p>
            } @else {
               <div class="crc-mini-loading" role="status" aria-label="Szálak betöltése"></div>
            }
         </ng-template>
      </regor-chat-block>
   `,
   styleUrl: './chat-recent-card.scss',
   styles: `
      .lat-list {
         display: flex;
         flex-direction: column;
         gap: 0.35rem;
         margin: 0;
         padding: 0;
         list-style: none;

         > li {
            min-width: 0;
         }
      }

      .lat-tile {
         align-items: center;
      }

      .lat-glyph {
         display: inline-flex;
         flex: 0 0 auto;
         align-items: center;
         justify-content: center;
         width: 2.1rem;
         height: 2.1rem;
         border-radius: 0.65rem;
         background: rgba(var(--bs-primary-rgb), 0.1);
         font-size: 0.9rem;
      }

      .lat-text {
         display: flex;
         flex: 1 1 auto;
         flex-direction: column;
         gap: 0.15rem;
         min-width: 0;
      }

      .lat-title {
         display: -webkit-box;
         overflow: hidden;
         font-size: 0.84rem;
         font-weight: 650;
         line-height: 1.3;
         overflow-wrap: anywhere;
         -webkit-box-orient: vertical;
         -webkit-line-clamp: 2;
         line-clamp: 2;
      }

      .lat-sub {
         display: flex;
         gap: 0.35rem;
         min-width: 0;
         font-size: 0.68rem;
         font-weight: 600;
         white-space: nowrap;
         opacity: 0.6;
      }

      .lat-mini {
         display: flex;
         flex-direction: column;
         gap: 0.15rem;
         margin: 0;
         padding: 0;
         list-style: none;
      }

      .lat-mini-row {
         display: flex;
         align-items: center;
         gap: 0.5rem;
         min-width: 0;
         padding: 0.3rem 0.45rem;
         border-radius: 0.6rem;
         color: inherit;
         text-decoration: none;
         transition: background 0.15s ease;

         &:hover {
            background: var(--cuv-hover);
         }

         &:focus-visible {
            outline: 2px solid var(--bs-primary);
            outline-offset: 1px;
         }
      }

      .lat-mini-glyph {
         flex: 0 0 auto;
         font-size: 0.8rem;
      }

      .lat-mini-title {
         flex: 1 1 auto;
         min-width: 0;
         overflow: hidden;
         font-size: 0.8rem;
         font-weight: 650;
         text-overflow: ellipsis;
         white-space: nowrap;
      }

      .lat-mini-more {
         margin: 0.2rem 0 0 0.45rem;
      }

      .lat-forum {
         min-width: 0;
         overflow: hidden;
         text-overflow: ellipsis;
      }
   `,
   imports: [
      RouterLink,
      FaIconComponent,
      FormatToNowPipe,
      ForumGlyphComponent,
      ChatBlockComponent,
      ChatBlockFullDirective,
      ChatBlockCompactDirective,
   ],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatLastActiveThreadsComponent extends ChatBlockBase<LastActiveThreadsBlock> {
   private readonly threadData = inject(ThreadDataService);
   private readonly watchedForums = toSignal(inject(EssentialDataService).getWatchedForums(), {
      initialValue: [],
   });

   public readonly compactCount = COMPACT_THREADS;

   public readonly threads = rxResource({
      params: () => (this.enabled() ? { block: this.block(), tick: this.ctx().refreshTick() } : undefined),
      stream: ({ params: { block: b } }) => this.threadData.getLastThreads(b.hours, b.count, b.search),
   });

   /** The threads with `created` as a real date (JSON gives a string). */
   public readonly list = computed(() =>
      (this.threads.value() ?? []).map((thread) => ({ ...thread, created: new Date(thread.created) })),
   );

   public readonly forumName = computed(() => {
      const names = new Map(this.watchedForums().map((forum) => [forum.disqusID, forum.name]));
      return (forumId: string) => names.get(forumId) || forumId;
   });

   public readonly subtitle = computed(() => {
      const b = this.block();
      const parts = [`elmúlt ${b.hours} óra`, `top ${b.count}`];
      if (b.search) parts.push(`„${b.search}”`);
      return parts.join(' · ');
   });
}
