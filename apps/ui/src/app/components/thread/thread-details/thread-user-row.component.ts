import { Component, computed, input, model, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { UserBadgeComponent } from '@components/user-badge/user-badge.component';
import { AvatarImageDirective } from '@app/directives/avatar-image.directive';
import { WithUserStatus } from '@app/mixins/with-user-status';
import { TimelineAxis, TimelineBar, TimelineSpan } from '@app/types/chart.type';
import { ThreadUser } from '@app/types/thread.type';
import { sumUser, toTimelineBars } from '@helpers/thread-activity.helper';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { format } from 'date-fns';

/** Height of each half of the timeline, in viewBox units. */
const HALF = 50;
/** Smallest drawn bar, so a single vote stays visible next to a busy user. */
const MIN_HEIGHT = 8;

type Readout = {
   index: number;
   /** Horizontal position in the track, percent. */
   left: number;
   time: string;
   bar: TimelineBar | undefined;
};

/**
 * One participant of a thread: their badge, totals and a timeline on the shared axis, with comments above the
 * middle line and cast votes below it. Expanding shows whom they replied to or voted on.
 */
@Component({
   selector: 'regor-thread-user-row',
   template: `
      <div class="tur-who">
         <a
            class="tur-avatar"
            [routerLink]="['/cadre-sheet', userId()]"
            [attr.aria-label]="name() + ' káderlapja'"
         >
            <span class="tur-avatar__initial" aria-hidden="true">{{ initial() }}</span>
            @if (!isUserDeleted() && userName()) {
               <img
                  #avatar="regorAvatar"
                  [regorAvatar]="userName()"
                  [class.tur-avatar__loaded]="avatar.loaded()"
                  alt=""
               />
            }
         </a>
         <div class="tur-identity">
            <div class="tur-name-row">
               <a class="tur-name" [routerLink]="['/cadre-sheet', userId()]">{{ name() }}</a>
               @if (userStatus()?.label; as label) {
                  <span class="tur-tag">{{ label }}</span>
               }
               @if (isUserBlocked()) {
                  <fa-icon class="tur-flag tur-flag--danger" [icon]="['fas', 'ban']" title="Blokkolt" />
               }
               @if (userStatus()?.disqusBlocked) {
                  <fa-icon class="tur-flag tur-flag--danger" [icon]="['fas', 'gavel']" title="Disqus blokk" />
               }
               @if (userStatus()?.flagbot) {
                  <fa-icon class="tur-flag" [icon]="['fas', 'robot']" title="Flagbot" />
               }
               @if (isUserDeleted()) {
                  <fa-icon class="tur-flag" [icon]="['fas', 'user-slash']" title="Törölt fiók" />
               }
            </div>
            <div class="tur-stats">
               <span [title]="totals().comments + ' komment, ebből ' + user().replies + ' válasz'">
                  <fa-icon [icon]="['fas', 'comment']" /> {{ totals().comments }}
               </span>
               <span class="tur-up" title="Leadott upvote">
                  <fa-icon [icon]="['fas', 'thumbs-up']" /> {{ totals().upvotes }}
               </span>
               <span class="tur-down" title="Leadott downvote">
                  <fa-icon [icon]="['fas', 'thumbs-down']" /> {{ totals().downvotes }}
               </span>
               <span class="tur-received" title="Kapott upvote, downvote és válasz">
                  kapott
                  <b class="tur-up">+{{ user().receivedUpvotes }}</b>
                  <b class="tur-down">−{{ user().receivedDownvotes }}</b>
                  <fa-icon [icon]="['fas', 'reply']" /> {{ user().receivedReplies }}
               </span>
            </div>
         </div>
         @if (user().partners.length) {
            <button
               type="button"
               class="tur-toggle"
               [attr.aria-expanded]="expanded()"
               [attr.aria-label]="name() + ' kapcsolatai'"
               title="Kikre reagált"
               (click)="expanded.set(!expanded())"
            >
               <fa-icon [icon]="['fas', expanded() ? 'chevron-up' : 'chevron-down']" />
            </button>
         }
      </div>

      <div
         class="tur-track"
         (pointermove)="onPointer($event)"
         (pointerdown)="onPointer($event)"
         (pointerleave)="onPointerLeave($event)"
      >
         <svg [attr.viewBox]="'0 0 ' + axis().count + ' 100'" preserveAspectRatio="none" aria-hidden="true">
            @for (span of streams(); track $index) {
               <rect
                  class="tur-stream"
                  [attr.x]="axis().count - span.to"
                  y="0"
                  [attr.width]="span.to - span.from"
                  height="100"
               />
            }
            <line class="tur-mid" x1="0" [attr.x2]="axis().count" y1="50" y2="50" />
            @for (bar of bars(); track bar.index) {
               @let width = barWidth();
               @let x = axis().count - 1 - bar.index + (1 - width) / 2;
               @if (bar.comments) {
                  @let h = height(bar.comments, maxComments());
                  <rect
                     class="tur-bar--comment"
                     [attr.x]="x"
                     [attr.y]="50 - h"
                     [attr.width]="width"
                     [attr.height]="h"
                  />
               }
               @if (bar.upvotes + bar.downvotes) {
                  @let votes = height(bar.upvotes + bar.downvotes, maxVotes());
                  @let upHeight = (votes * bar.upvotes) / (bar.upvotes + bar.downvotes);
                  <rect
                     class="tur-bar--up"
                     [attr.x]="x"
                     y="50"
                     [attr.width]="width"
                     [attr.height]="upHeight"
                  />
                  <rect
                     class="tur-bar--down"
                     [attr.x]="x"
                     [attr.y]="50 + upHeight"
                     [attr.width]="width"
                     [attr.height]="votes - upHeight"
                  />
               }
            }
         </svg>
         @if (readout(); as r) {
            <span class="tur-cursor" [style.left.%]="r.left"></span>
            <span
               class="tur-readout"
               [style.left.%]="r.left"
               [style.transform]="'translateX(-' + r.left + '%)'"
            >
               <b>{{ r.time }}</b>
               @if (r.bar; as bar) {
                  <span><fa-icon [icon]="['fas', 'comment']" /> {{ bar.comments }}</span>
                  <span class="tur-up"><fa-icon [icon]="['fas', 'thumbs-up']" /> {{ bar.upvotes }}</span>
                  <span class="tur-down"
                     ><fa-icon [icon]="['fas', 'thumbs-down']" /> {{ bar.downvotes }}</span
                  >
               }
            </span>
         }
      </div>

      @if (expanded()) {
         <ul class="tur-partners">
            @for (partner of user().partners.slice(0, shownPartners); track partner.userId) {
               <li>
                  <a [routerLink]="['/cadre-sheet', partner.userId]">
                     <regor-user-badge [userId]="partner.userId" [removeEnabled]="false" />
                  </a>
                  <span class="tur-partner-counts">
                     @if (partner.replies) {
                        <span title="Válasz"
                           ><fa-icon [icon]="['fas', 'reply']" /> {{ partner.replies }}</span
                        >
                     }
                     @if (partner.upvotes) {
                        <span class="tur-up" title="Upvote">
                           <fa-icon [icon]="['fas', 'thumbs-up']" /> {{ partner.upvotes }}
                        </span>
                     }
                     @if (partner.downvotes) {
                        <span class="tur-down" title="Downvote">
                           <fa-icon [icon]="['fas', 'thumbs-down']" /> {{ partner.downvotes }}
                        </span>
                     }
                  </span>
               </li>
            }
         </ul>
      }
   `,
   styleUrls: ['./thread-user-row.component.scss'],
   imports: [AvatarImageDirective, FaIconComponent, RouterLink, UserBadgeComponent],
})
export class ThreadUserRowComponent extends WithUserStatus {
   public override readonly userId = model.required<string>();
   public readonly user = input.required<ThreadUser>();
   public readonly axis = input.required<TimelineAxis>();
   public readonly streams = input<TimelineSpan[]>([]);
   /** Largest bar of any user, so the rows are comparable. */
   public readonly maxComments = input.required<number>();
   public readonly maxVotes = input.required<number>();
   /** Width of a bar in viewBox units, at most 1 (one slot of the axis). */
   public readonly barWidth = input(0.7);

   /** Partners listed when a row is expanded, strongest first. */
   public readonly shownPartners = 8;
   public readonly expanded = signal(false);
   public readonly readout = signal<Readout | null>(null);

   public readonly bars = computed(() => toTimelineBars(this.user(), this.axis()));
   public readonly totals = computed(() => sumUser(this.user()));
   public readonly userName = computed(
      () => this.userStatus()?.lastKnownNames?.userName ?? this.user().userName,
   );
   public readonly name = computed(
      () =>
         this.userStatus()?.customName ||
         this.userStatus()?.lastKnownNames?.displayName ||
         this.user().displayName ||
         `#${this.user().userId}`,
   );
   public readonly initial = computed(() => this.name().replace(/^#/, '').charAt(0).toUpperCase());

   public height(value: number, max: number): number {
      return Math.max(MIN_HEIGHT, (value / Math.max(1, max)) * (HALF - 2));
   }

   public onPointer(event: PointerEvent) {
      const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
      const { start, step, count } = this.axis();
      const slot = Math.min(
         count - 1,
         Math.max(0, Math.floor(((event.clientX - rect.left) / rect.width) * count)),
      );
      const index = count - 1 - slot;
      const from = start + index * step;
      const pattern = step * count > 24 * 3_600_000 ? 'MM.dd. HH:mm' : 'HH:mm';
      this.readout.set({
         index,
         left: ((slot + 0.5) / count) * 100,
         time: `${format(from, pattern)} – ${format(from + step, 'HH:mm')}`,
         bar: this.bars().find((b) => b.index === index),
      });
   }

   /** A tap keeps its readout; only a mouse leaving clears it. */
   public onPointerLeave(event: PointerEvent) {
      if (event.pointerType === 'mouse') {
         this.readout.set(null);
      }
   }
}
