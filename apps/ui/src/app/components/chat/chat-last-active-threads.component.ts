import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { LastActiveThreadsBlock } from '@app/types/chat.type';
import { FormatToNowPipe } from '@app/pipes/format-to-now.pipe';
import { EssentialDataService } from '@services/data/essential-data.service';
import { ThreadDataService } from '@services/data/thread-data.service';
import { ForumGlyphComponent } from '../forum-glyph/forum-glyph.component';
import { ChatCollapseDirective } from './chat-collapse.directive';

/** Makes the ids of the collapsible bodies unique. */
let nextInstance = 0;

/**
 * A `lastActiveThreads` block: the threads of the last hours (`GET /api/threads`), in the endpoint's own order.
 * The window is relative to now, so it can be loaded again. Titles wrap to two lines instead of being cut short,
 * so they stay readable on phones.
 */
@Component({
   selector: 'regor-chat-last-active-threads',
   template: `
      <section class="crc" aria-label="Legutóbb aktív szálak">
         <div class="crc-head">
            <button
               type="button"
               class="crc-toggle"
               [attr.aria-expanded]="open()"
               [attr.aria-controls]="bodyId"
               [title]="open() ? 'Összecsukás' : 'Kinyitás'"
               (click)="open.set(!open())"
            >
               <span class="crc-icon" aria-hidden="true"><fa-icon [icon]="['fas', 'fire']" /></span>
               <span class="crc-heading">
                  <span class="crc-kind">Legutóbb aktív szálak</span>
                  <span class="crc-sub">{{ subtitle() }}</span>
               </span>
               <span class="collapse-chevron" aria-hidden="true"><fa-icon [icon]="['fas', 'chevron-down']" /></span>
            </button>
            <button
               type="button"
               class="crc-refresh"
               title="Frissítés"
               aria-label="Frissítés"
               [disabled]="threads.isLoading()"
               (click)="threads.reload()"
            >
               <fa-icon [icon]="['fas', 'rotate']" [animation]="threads.isLoading() ? 'spin' : undefined" />
               <span class="crc-refresh-text">Frissítés</span>
            </button>
         </div>

         <div [regorChatCollapse]="open()" [id]="bodyId">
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
                                          ><fa-icon [icon]="['fas', 'comments']" />{{ thread.commentCount }}</span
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
                     <button type="button" (click)="threads.reload()">Újra</button>
                  </p>
               } @else {
                  <div class="crc-skeletons" aria-hidden="true">
                     <div class="crc-skeleton"></div>
                     <div class="crc-skeleton"></div>
                     <div class="crc-skeleton"></div>
                  </div>
               }
            </div>
         </div>
      </section>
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

      .lat-forum {
         min-width: 0;
         overflow: hidden;
         text-overflow: ellipsis;
      }
   `,
   imports: [RouterLink, FaIconComponent, FormatToNowPipe, ForumGlyphComponent, ChatCollapseDirective],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatLastActiveThreadsComponent {
   private readonly threadData = inject(ThreadDataService);
   private readonly watchedForums = toSignal(inject(EssentialDataService).getWatchedForums(), {
      initialValue: [],
   });

   public readonly block = input.required<LastActiveThreadsBlock>();
   public readonly open = model(true);

   public readonly bodyId = `lat-body-${nextInstance++}`;

   public readonly threads = rxResource({
      params: () => this.block(),
      stream: ({ params: b }) => this.threadData.getLastThreads(b.hours, b.count, b.search),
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
