import { ChangeDetectionStrategy, Component, computed, inject, input, model, output } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { LastActiveUsersBlock } from '@app/types/chat.type';
import { FormatToNowPipe } from '@app/pipes/format-to-now.pipe';
import { EssentialDataService } from '@services/data/essential-data.service';
import { UserDataService } from '@services/data/user-data.service';
import { ForumGlyphComponent } from '../forum-glyph/forum-glyph.component';
import { ChatCollapseDirective } from './chat-collapse.directive';
import { ChatVoterComponent } from './chat-voter.component';

/** Makes the ids of the collapsible bodies unique. */
let nextInstance = 0;

/**
 * A `lastActiveUsers` block: the users who commented recently, per forum, most recent first
 * (`GET /api/users/recent-user-activity`). The list is relative to now, so it can be loaded again.
 * Each user is a tile (one column on phones, a grid on wide cards); a faint bar shows the comments against the
 * busiest user of the forum.
 */
@Component({
   selector: 'regor-chat-last-active-users',
   template: `
      <section class="crc" aria-label="Legutóbb aktív felhasználók">
         <div class="crc-head">
            <button
               type="button"
               class="crc-toggle"
               [attr.aria-expanded]="open()"
               [attr.aria-controls]="bodyId"
               [title]="open() ? 'Összecsukás' : 'Kinyitás'"
               (click)="open.set(!open())"
            >
               <span class="crc-icon" aria-hidden="true"><fa-icon [icon]="['fas', 'users']" /></span>
               <span class="crc-heading">
                  <span class="crc-kind">Legutóbb aktív felhasználók</span>
                  <span class="crc-sub">{{ subtitle() }}</span>
               </span>
               <span class="collapse-chevron" aria-hidden="true"><fa-icon [icon]="['fas', 'chevron-down']" /></span>
            </button>
            <button
               type="button"
               class="crc-refresh"
               title="Frissítés"
               aria-label="Frissítés"
               [disabled]="activity.isLoading()"
               (click)="activity.reload()"
            >
               <fa-icon [icon]="['fas', 'rotate']" [animation]="activity.isLoading() ? 'spin' : undefined" />
               <span class="crc-refresh-text">Frissítés</span>
            </button>
         </div>

         <div [regorChatCollapse]="open()" [id]="bodyId">
            <div class="crc-body">
               @if (activity.hasValue()) {
                  @for (forum of forums(); track forum.forumId) {
                     <section class="crc-section">
                        <h5 class="crc-section-title">
                           <regor-forum-glyph [forumId]="forum.forumId" [showFallback]="false" />
                           <span class="crc-section-name">{{ forumName()(forum.forumId) }}</span>
                           <span class="crc-section-count">{{ forum.activity.length }}</span>
                        </h5>
                        <ul class="lau-grid" role="list">
                           @for (entry of forum.activity; track entry.userId) {
                              <li>
                                 <button
                                    type="button"
                                    class="crc-tile lau-tile"
                                    title="Káderlap megnyitása"
                                    [style.--lau-share]="entry.count / forum.max"
                                    (click)="userOpened.emit(entry.userId)"
                                 >
                                    <regor-chat-voter class="lau-user" [userId]="entry.userId" />
                                    <span class="crc-meta">
                                       <span class="crc-count" [title]="entry.count + ' komment'"
                                          ><fa-icon [icon]="['fas', 'comments']" />{{ entry.count }}</span
                                       >
                                       <span class="crc-time">{{ entry.lastTime | formatToNow }}</span>
                                    </span>
                                 </button>
                              </li>
                           }
                        </ul>
                     </section>
                  } @empty {
                     <p class="crc-empty"><fa-icon [icon]="['fas', 'box-open']" />Nincs friss aktivitás.</p>
                  }
               } @else if (activity.error()) {
                  <p class="crc-error">
                     <fa-icon [icon]="['fas', 'triangle-exclamation']" />Nem sikerült betölteni a felhasználókat.
                     <button type="button" (click)="activity.reload()">Újra</button>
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
      .lau-grid {
         display: grid;
         grid-template-columns: 1fr;
         gap: 0.35rem;
         margin: 0;
         padding: 0;
         list-style: none;

         > li {
            min-width: 0;
         }
      }

      @container crc (min-width: 34rem) {
         .lau-grid {
            grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
         }
      }

      .lau-tile {
         --cv-size: 2.1rem;

         font-size: 0.84rem;
         font-weight: 650;

         /* The user's share of the forum's comments, as a faint fill from the left. */
         &::before {
            content: '';
            position: absolute;
            inset: 0 auto 0 0;
            width: calc(var(--lau-share, 0) * 100%);
            background: linear-gradient(90deg, rgba(var(--bs-primary-rgb), 0.08), rgba(var(--bs-primary-rgb), 0.03));
            pointer-events: none;
         }

         > * {
            position: relative;
         }
      }

      .lau-user {
         flex: 1 1 auto;
      }
   `,
   imports: [FaIconComponent, FormatToNowPipe, ForumGlyphComponent, ChatVoterComponent, ChatCollapseDirective],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatLastActiveUsersComponent {
   private readonly userData = inject(UserDataService);
   private readonly watchedForums = toSignal(inject(EssentialDataService).getWatchedForums(), {
      initialValue: [],
   });

   public readonly block = input.required<LastActiveUsersBlock>();
   public readonly open = model(true);
   public readonly userOpened = output<string>();

   public readonly bodyId = `lau-body-${nextInstance++}`;

   public readonly activity = rxResource({
      params: () => this.block(),
      stream: ({ params: b }) => this.userData.getRecentUserActivity(b.forumId, b.count),
   });

   /** The forums with dates parsed and the most comments of any user, for the share bars. */
   public readonly forums = computed(() =>
      (this.activity.value() ?? []).map((forum) => ({
         forumId: forum.forumId,
         max: Math.max(1, ...forum.activity.map((entry) => entry.count)),
         activity: forum.activity.map((entry) => ({ ...entry, lastTime: new Date(entry.lastTime) })),
      })),
   );

   public readonly forumName = computed(() => {
      const names = new Map(this.watchedForums().map((forum) => [forum.disqusID, forum.name]));
      return (forumId: string) => names.get(forumId) || forumId;
   });

   public readonly subtitle = computed(() => {
      const b = this.block();
      const where = b.forumId ? this.forumName()(b.forumId) : 'Minden figyelt fórum';
      return `${where} · top ${b.count}`;
   });
}
