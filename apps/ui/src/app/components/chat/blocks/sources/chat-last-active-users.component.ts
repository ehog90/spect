import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { LastActiveUsersBlock } from '@app/types/chat.type';
import { FormatToNowPipe } from '@app/pipes/format-to-now.pipe';
import { EssentialDataService } from '@services/data/essential-data.service';
import { UserDataService } from '@services/data/user-data.service';
import { ForumGlyphComponent } from '../../../forum-glyph/forum-glyph.component';
import { ChatBlockBase } from '../../shared/chat-block/chat-block-base';
import { ChatBlockComponent } from '../../shared/chat-block/chat-block.component';
import {
   ChatBlockCompactDirective,
   ChatBlockFullDirective,
} from '../../shared/chat-block/chat-block-views.directive';
import { ChatVoterComponent } from '../../shared/chat-voter.component';

/** Faces in the condensed view. */
const RECENT_FACES = 8;

/**
 * A `lastActiveUsers` block: the users who commented recently, per forum, most recent first
 * (`GET /api/users/recent-user-activity`). The list is relative to now, so it can be loaded again.
 * Each user is a tile (one column on phones, a grid on wide cards); a faint bar shows the comments against the
 * busiest user of the forum.
 */
@Component({
   selector: 'regor-chat-last-active-users',
   template: `
      <regor-chat-block
         [ctx]="ctx()"
         kind="Legutóbb aktív felhasználók"
         [subtitle]="subtitle()"
         icon="users"
         [loading]="activity.isLoading()"
         ariaLabel="Legutóbb aktív felhasználók"
      >
         <ng-template chatBlockFull>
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
                                    (click)="openUser(entry.userId)"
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
                     <fa-icon [icon]="['fas', 'triangle-exclamation']" />Nem sikerült betölteni a
                     felhasználókat.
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
            <div class="crc-mini">
               @if (activity.hasValue()) {
                  @if (recent().length > 0) {
                     <span class="crc-mini-faces">
                        @for (entry of recent(); track entry.userId) {
                           <button type="button" title="Káderlap megnyitása" (click)="openUser(entry.userId)">
                              <regor-chat-voter [userId]="entry.userId" [showName]="false" />
                           </button>
                        }
                     </span>
                     <span class="crc-mini-note"
                        ><strong>{{ userCount() }}</strong> felhasználó ·
                        <strong>{{ forums().length }}</strong> fórum</span
                     >
                     <span class="crc-mini-note">legutóbb {{ recent()[0].lastTime | formatToNow }}</span>
                  } @else {
                     <p class="crc-empty"><fa-icon [icon]="['fas', 'box-open']" />Nincs friss aktivitás.</p>
                  }
               } @else if (activity.error()) {
                  <p class="crc-error">
                     <fa-icon [icon]="['fas', 'triangle-exclamation']" />Nem sikerült betölteni a
                     felhasználókat.
                     <button type="button" (click)="ctx().refresh()">Újra</button>
                  </p>
               } @else {
                  <div class="crc-mini-loading" role="status" aria-label="Felhasználók betöltése"></div>
               }
            </div>
         </ng-template>
      </regor-chat-block>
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

      @container cuv (min-width: 34rem) {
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
            background: linear-gradient(
               90deg,
               rgba(var(--bs-primary-rgb), 0.08),
               rgba(var(--bs-primary-rgb), 0.03)
            );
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
   imports: [
      FaIconComponent,
      FormatToNowPipe,
      ForumGlyphComponent,
      ChatVoterComponent,
      ChatBlockComponent,
      ChatBlockFullDirective,
      ChatBlockCompactDirective,
   ],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatLastActiveUsersComponent extends ChatBlockBase<LastActiveUsersBlock> {
   private readonly userData = inject(UserDataService);
   private readonly watchedForums = toSignal(inject(EssentialDataService).getWatchedForums(), {
      initialValue: [],
   });

   public readonly activity = rxResource({
      params: () => (this.enabled() ? { block: this.block(), tick: this.ctx().refreshTick() } : undefined),
      stream: ({ params: { block: b } }) => this.userData.getRecentUserActivity(b.forumId, b.count),
   });

   /** The forums with dates parsed and the most comments of any user, for the share bars. */
   public readonly forums = computed(() =>
      (this.activity.value() ?? []).map((forum) => ({
         forumId: forum.forumId,
         max: Math.max(1, ...forum.activity.map((entry) => entry.count)),
         activity: forum.activity.map((entry) => ({ ...entry, lastTime: new Date(entry.lastTime) })),
      })),
   );

   /** The condensed view's faces: the most recently active users of all forums, each once. */
   public readonly recent = computed(() => {
      const seen = new Set<string>();
      return this.forums()
         .flatMap((forum) => forum.activity)
         .sort((a, b) => b.lastTime.getTime() - a.lastTime.getTime())
         .filter((entry) => !seen.has(entry.userId) && !!seen.add(entry.userId))
         .slice(0, RECENT_FACES);
   });

   public readonly userCount = computed(
      () => new Set(this.forums().flatMap((forum) => forum.activity.map((entry) => entry.userId))).size,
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
