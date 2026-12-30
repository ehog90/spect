import { Component, computed, input, model, output, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AvatarImageDirective } from '@app/directives/avatar-image.directive';
import { WithUserStatus } from '@app/mixins/with-user-status';
import { CommentShare } from '@app/types/chart.type';
import { formatShare } from '@helpers/thread-activity.helper';

/**
 * How much of a commenter fits where it is drawn: a `row` of the list, or a segment of the bar with their
 * name and numbers (`full`), only their picture (`avatar`) or nothing but their colour (`bare`).
 */
export type CommentShareVariant = 'row' | 'full' | 'avatar' | 'bare';

/** One commenter of the comment share chart, coloured by their profile picture. */
@Component({
   selector: 'regor-comment-share-item',
   template: `
      <a
         class="csi"
         [routerLink]="clickable() ? ['/cadre-sheet', userId()] : null"
         [attr.aria-label]="summary()"
         [title]="summary()"
      >
         <span class="csi-avatar" aria-hidden="true">
            {{ initial() }}
            @if (!isUserDeleted() && userName()) {
               <img
                  #avatar="regorAvatar"
                  [regorAvatar]="userName()"
                  [class.csi-avatar__loaded]="avatar.loaded()"
                  alt=""
               />
            }
         </span>
         @if (variant() === 'full' || variant() === 'row') {
            <span class="csi-text">
               <span class="csi-name">{{ name() }}</span>
               <span class="csi-data">
                  @if (variant() === 'full') {
                     <b>{{ percent() }}</b> · {{ share().comments }} db
                  } @else {
                     <b class="csi-percent">{{ percent() }}</b>
                     <span class="csi-count">{{ share().comments }} komment</span>
                     <span class="csi-votes">
                        <span class="csi-up">+{{ share().receivedUpvotes }}</span>
                        <span class="csi-down">−{{ share().receivedDownvotes }}</span>
                     </span>
                  }
               </span>
            </span>
         }
      </a>
   `,
   styleUrls: ['./thread-comment-share-item.component.scss'],
   imports: [AvatarImageDirective, RouterLink],
   host: {
      '[class]': '"csi-host csi-host--" + variant()',
      '[class.csi-host--dim]': 'dimmed()',
      '[style.--cs-color]': 'palette()?.light ?? null',
      '[style.--cs-ink]': 'palette()?.dark ?? null',
      '[style.--cs-fill]': 'meter() * 100 + "%"',
      '(pointerenter)': 'onHover($event, true)',
      '(pointerleave)': 'onHover($event, false)',
   },
})
export class ThreadCommentShareItemComponent extends WithUserStatus {
   public override readonly userId = model.required<string>();
   public readonly share = input.required<CommentShare>();
   public readonly variant = input.required<CommentShareVariant>();
   /** Another commenter is highlighted. */
   public readonly dimmed = input(false);
   /** Fill of a row's background, relative to the largest share. */
   public readonly meter = input(0);
   public readonly highlighted = output<boolean>();

   private readonly avatar = viewChild(AvatarImageDirective);
   public readonly palette = computed(() => this.avatar()?.palette() ?? null);
   public readonly clickable = computed(() => this.variant() === 'row' || this.variant() === 'full');
   public readonly userName = computed(
      () => this.userStatus()?.lastKnownNames?.userName ?? this.share().userName,
   );
   public readonly name = computed(
      () =>
         this.userStatus()?.customName ||
         this.userStatus()?.lastKnownNames?.displayName ||
         this.share().displayName ||
         `#${this.share().userId}`,
   );
   public readonly initial = computed(() => this.name().replace(/^#/, '').charAt(0).toUpperCase());
   public readonly percent = computed(() => formatShare(this.share().share));
   public readonly summary = computed(() => {
      const { comments, replies, receivedUpvotes, receivedDownvotes } = this.share();
      return (
         `${this.name()}: ${this.percent()}, ${comments} komment, ebből ${replies} válasz, ` +
         `kapott +${receivedUpvotes} / −${receivedDownvotes}`
      );
   });

   public onHover(event: PointerEvent, over: boolean) {
      // A tap would leave the highlight stuck.
      if (event.pointerType === 'mouse') {
         this.highlighted.emit(over);
      }
   }
}
