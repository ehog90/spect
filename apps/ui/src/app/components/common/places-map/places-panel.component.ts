import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, input, signal, viewChild } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { Comment } from '@app/types/comment.type';
import { CompactCommentComponent } from '@components/common/compact-comment/compact-comment.component';
import { commentMarkers, downloadKml } from '@helpers/comment-places.helper';
import { PlacesMapComponent } from './places-map.component';

/**
 * The places of a list of comments on a map, with a KML download. A comment is shown below the map only once one of
 * its places is clicked. Shared by the thread page and the cadre sheet; the caller loads the comments.
 */
@Component({
   selector: 'regor-places-panel',
   template: `
      <regor-places-map
         [markers]="markers()"
         [comments]="comments()"
         [commentLinks]="true"
         [label]="label()"
         (markerSelected)="select($event.commentId)"
         (commentOpened)="showComment($event)"
      />
      @if (selected(); as comment) {
         <div class="pp-selected" #selectedCard aria-live="polite">
            <div class="pp-selected-bar">
               <span class="pp-selected-thread" [title]="comment.threadBody.name">{{ comment.threadBody.name }}</span>
               <button type="button" class="pp-close" (click)="selectedId.set(null)" aria-label="Komment bezárása">
                  <fa-icon [icon]="['fas', 'xmark']" />
               </button>
            </div>
            <regor-compact-comment [comment]="comment" />
         </div>
      }
      <div class="pp-footer">
         @if (!selected()) {
            <span class="pp-hint">Kattints egy helyre a kommentje megnyitásához.</span>
         }
         <button type="button" class="pp-export" (click)="exportKml()" title="Letöltés KML-ként, Google Earth-be importálható">
            <fa-icon [icon]="['fas', 'earth-europe']" />Google Earth (KML)
         </button>
      </div>
   `,
   styles: `
      :host {
         display: block;
         min-width: 0;
      }

      .pp-selected {
         margin-top: 0.8rem;
         animation: pp-in 0.2s ease-out;
      }

      // The close button has a bar of its own above the comment, so it never covers it.
      .pp-selected-bar {
         display: flex;
         align-items: center;
         gap: 0.5rem;
         margin-bottom: 0.3rem;
         padding-left: 0.2rem;
      }

      .pp-selected-thread {
         flex: 1 1 auto;
         min-width: 0;
         overflow: hidden;
         font-size: 0.78rem;
         font-weight: 600;
         text-overflow: ellipsis;
         white-space: nowrap;
         opacity: 0.8;
      }

      .pp-close {
         display: grid;
         flex: 0 0 auto;
         place-items: center;
         width: 1.9rem;
         height: 1.9rem;
         padding: 0;
         border: 0;
         border-radius: 50%;
         background: transparent;
         color: var(--bs-primary);
         font-size: 1rem;
         cursor: pointer;

         &:hover {
            background: color-mix(in srgb, var(--bs-primary) 12%, transparent);
         }

         &:focus-visible {
            outline: 2px solid var(--bs-primary);
            outline-offset: -2px;
         }
      }

      @keyframes pp-in {
         from {
            opacity: 0;
            transform: translateY(-0.3rem);
         }
      }

      .pp-footer {
         display: flex;
         flex-wrap: wrap;
         align-items: center;
         justify-content: space-between;
         gap: 0.5rem;
         margin-top: 0.6rem;
      }

      .pp-hint {
         font-size: 0.8rem;
         opacity: 0.7;
      }

      .pp-export {
         display: inline-flex;
         align-items: center;
         gap: 0.45rem;
         margin-left: auto;
         padding: 0.35rem 0.8rem;
         border-radius: 0.6rem;
         border: 1px solid rgba(var(--bs-primary-rgb), 0.4);
         background: none;
         color: var(--bs-primary);
         font-size: 0.82rem;
         font-weight: 600;
         cursor: pointer;
      }
   `,
   imports: [FaIconComponent, CompactCommentComponent, PlacesMapComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlacesPanelComponent {
   public readonly comments = input.required<Comment[]>();
   public readonly label = input('Helyek');
   /** Name of the KML document and of the downloaded file (without `.kml`). */
   public readonly kmlName = input('Helyek');
   public readonly kmlFile = input('helyek');

   /** Unchanged places keep the same array, so a reload does not redraw the map. */
   protected readonly markers = computed(() => this.comments().flatMap(commentMarkers), {
      equal: (a, b) => JSON.stringify(a) === JSON.stringify(b),
   });

   /** The comment of the clicked place; null until a place is clicked, or when it is no longer in the list. */
   protected readonly selectedId = signal<string | null>(null);
   protected readonly selected = computed(
      () => this.comments().find((c) => c.commentBody.disqusId === this.selectedId()) ?? null,
   );
   private readonly selectedCard = viewChild<ElementRef<HTMLElement>>('selectedCard');

   constructor() {
      // "Komment megnyitása" in a popup scrolls the card into view once it is drawn.
      effect(() => this.selectedCard()?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
   }

   protected select(commentId: string | null): void {
      if (commentId) this.selectedId.set(commentId);
   }

   protected showComment(commentId: string): void {
      this.selectedId.set(commentId);
   }

   protected exportKml(): void {
      downloadKml(this.markers(), this.kmlName(), `${this.kmlFile()}.kml`);
   }
}
