import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { EssentialDataService } from '@services/data/essential-data.service';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { ChatUserImages } from '@app/types/chat.type';
import type { Media } from '@app/types/media.type';
import { SettingsState } from '@app/store/settings/settings.state';
import { Store } from '@ngxs/store';
import { MediaDataService } from '@services/data/media-data.service';
import { StillImageComponent } from '../../../still-image/still-image.component';
import { ModalWindowService } from '@services/modal-window.service';
import { ChatBlockBase } from '../../shared/chat-block/chat-block-base';
import { ChatBlockComponent } from '../../shared/chat-block/chat-block.component';
import {
   ChatBlockCompactDirective,
   ChatBlockFullDirective,
} from '../../shared/chat-block/chat-block-views.directive';

/** The API's value for "every forum". */
const ALL_FORUMS = 'ALL';
/** Pictures in the condensed view. */
const COMPACT_IMAGES = 8;

/**
 * A `userImages` block: the user's latest pictures, loaded with the block's parameters from the same endpoint as the
 * media gallery, as a grid of tiles (one row of small ones when condensed). A tile opens the picture viewer, paging
 * through the block's pictures.
 */
@Component({
   selector: 'regor-chat-user-images',
   template: `
      <regor-chat-block
         [ctx]="ctx()"
         [kind]="title()"
         [subtitle]="subtitle()"
         icon="images"
         [userId]="block().userId"
         [loading]="images.isLoading()"
      >
         <ng-template chatBlockFull>
            @if (images.value(); as list) {
               @if (list.length > 0) {
                  <div class="cui-grid" role="list" aria-label="Képek">
                     @for (image of list; track image.name) {
                        @let thumb = thumbnail(image);
                        <button
                           type="button"
                           role="listitem"
                           class="cui-tile"
                           [style.background-image]="
                              animatedImages() || !image.isAnimated ? 'url(' + thumb + ')' : null
                           "
                           [attr.aria-label]="'Kép megnyitása' + (image.isAnimated ? ' (GIF)' : '')"
                           (click)="openImage(image, list)"
                        >
                           @if (!animatedImages() && image.isAnimated) {
                              <regor-still-image class="cui-still" [src]="thumb" />
                           }
                           @if (image.isAnimated) {
                              <span class="cui-badge">GIF</span>
                           }
                        </button>
                     }
                  </div>
               } @else {
                  <p class="cui-state"><fa-icon [icon]="['fas', 'images']" />{{ emptyText() }}</p>
               }
            } @else if (images.error()) {
               <p class="cui-state">
                  <fa-icon [icon]="['fas', 'triangle-exclamation']" />Nem sikerült betölteni a képeket.
                  <button type="button" class="cui-retry" (click)="ctx().refresh()">Újra</button>
               </p>
            } @else {
               <div class="cui-grid" aria-hidden="true">
                  @for (n of placeholders(); track n) {
                     <span class="cui-tile cui-tile-loading"></span>
                  }
               </div>
            }
         </ng-template>
         <ng-template chatBlockCompact>
            @if (images.value(); as list) {
               @if (list.length > 0) {
                  <div class="cui-strip" role="list" aria-label="Képek">
                     @for (image of list.slice(0, compactCount); track image.name) {
                        @let thumb = thumbnail(image);
                        <button
                           type="button"
                           role="listitem"
                           class="cui-tile cui-tile-mini"
                           [style.background-image]="
                              animatedImages() || !image.isAnimated ? 'url(' + thumb + ')' : null
                           "
                           [attr.aria-label]="'Kép megnyitása' + (image.isAnimated ? ' (GIF)' : '')"
                           (click)="openImage(image, list)"
                        >
                           @if (!animatedImages() && image.isAnimated) {
                              <regor-still-image class="cui-still" [src]="thumb" />
                           }
                        </button>
                     }
                     @if (list.length > compactCount) {
                        <span class="cui-more">+{{ list.length - compactCount }}</span>
                     }
                  </div>
               } @else {
                  <p class="cui-state"><fa-icon [icon]="['fas', 'images']" />{{ emptyText() }}</p>
               }
            } @else if (images.error()) {
               <p class="cui-state">
                  <fa-icon [icon]="['fas', 'triangle-exclamation']" />Nem sikerült betölteni a képeket.
                  <button type="button" class="cui-retry" (click)="ctx().refresh()">Újra</button>
               </p>
            } @else {
               <div class="cui-strip" aria-hidden="true">
                  @for (n of compactPlaceholders; track n) {
                     <span class="cui-tile cui-tile-mini cui-tile-loading"></span>
                  }
               </div>
            }
         </ng-template>
      </regor-chat-block>
   `,
   styles: `
      :host {
         display: block;
         min-width: 0;
      }

      .cui-grid {
         display: grid;
         grid-template-columns: repeat(auto-fill, minmax(5.5rem, 1fr));
         gap: 0.35rem;

         @media (max-width: 575.98px) {
            grid-template-columns: repeat(auto-fill, minmax(4.5rem, 1fr));
         }
      }

      .cui-tile {
         position: relative;
         display: inline-flex;
         align-items: center;
         justify-content: center;
         width: 100%;
         aspect-ratio: 1;
         overflow: hidden;
         padding: 0;
         border-radius: 0.75rem;
         border: 1px solid rgba(var(--bs-primary-rgb), 0.25);
         background-color: rgba(var(--bs-primary-rgb), 0.1);
         background-position: center;
         background-size: cover;
         color: #fff;
         cursor: pointer;
         transition:
            border-color 0.15s ease,
            transform 0.15s ease;

         &:hover,
         &:focus-visible {
            border-color: var(--bs-primary);
            transform: scale(1.03);
            outline: none;
         }
      }

      /* The condensed view: one row of small tiles. */
      .cui-strip {
         display: flex;
         flex-wrap: wrap;
         align-items: center;
         gap: 0.3rem;
      }

      .cui-tile-mini {
         width: 2.75rem;
         border-radius: 0.55rem;

         @media (pointer: coarse) {
            width: 3.1rem;
         }
      }

      .cui-more {
         padding: 0 0.4rem;
         font-size: 0.78rem;
         font-weight: 800;
         opacity: 0.7;
      }

      .cui-tile-loading {
         cursor: default;
         animation: cui-pulse 1.4s ease-in-out infinite;

         &:hover {
            transform: none;
         }
      }

      @keyframes cui-pulse {
         50% {
            opacity: 0.5;
         }
      }

      .cui-still {
         position: absolute;
         inset: 0;
         width: 100%;
         height: 100%;
         object-fit: cover;
      }

      .cui-badge {
         position: absolute;
         left: 0.25rem;
         bottom: 0.25rem;
         z-index: 1;
         padding: 0 0.3rem;
         border-radius: 999px;
         background: rgba(0, 0, 0, 0.65);
         font-size: 0.58rem;
         font-weight: 700;
         letter-spacing: 0.04em;
         line-height: 1.4;
      }

      .cui-state {
         display: flex;
         flex-wrap: wrap;
         align-items: center;
         gap: 0.5rem;
         margin: 0;
         padding: 0.4rem 0.2rem;
         font-size: 0.8rem;
         font-weight: 600;
         opacity: 0.7;
      }

      .cui-retry {
         padding: 0.15rem 0.7rem;
         border: 1px solid rgba(var(--bs-primary-rgb), 0.3);
         border-radius: 999px;
         background: rgba(var(--bs-primary-rgb), 0.08);
         color: var(--bs-primary);
         font: inherit;
         cursor: pointer;
      }

      @media (prefers-reduced-motion: reduce) {
         .cui-tile {
            transition: none;

            &:hover,
            &:focus-visible {
               transform: none;
            }
         }

         .cui-tile-loading {
            animation: none;
         }
      }
   `,
   imports: [
      FaIconComponent,
      StillImageComponent,
      ChatBlockComponent,
      ChatBlockFullDirective,
      ChatBlockCompactDirective,
   ],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatUserImagesComponent extends ChatBlockBase<ChatUserImages> {
   private readonly mediaData = inject(MediaDataService);
   private readonly modal = inject(ModalWindowService);
   private readonly forums = toSignal(inject(EssentialDataService).getWatchedForums(), { initialValue: [] });

   public readonly compactCount = COMPACT_IMAGES;
   public readonly compactPlaceholders = Array.from({ length: COMPACT_IMAGES }, (_, i) => i);

   /** Same setting as the gallery: GIFs stay still unless the user turned animation on. */
   public readonly animatedImages = inject(Store).selectSignal(SettingsState.getAnimatedImagesEnabled);

   public readonly images = rxResource({
      params: () => (this.enabled() ? { block: this.block(), tick: this.ctx().refreshTick() } : undefined),
      stream: ({ params: { block: b } }) =>
         this.mediaData.getSavedMediaByUserId(
            b.userId,
            b.imageKind ?? 'ALL',
            b.forumId ?? ALL_FORUMS,
            b.limit || 12,
         ),
   });

   /** As many placeholder tiles as pictures were asked for, up to two rows' worth. */
   public readonly placeholders = computed(() =>
      Array.from({ length: Math.min(this.block().limit || 12, 12) }, (_, i) => i),
   );

   public readonly emptyText = computed(() => {
      const kind = this.block().imageKind;
      return kind === 'ANIMATED'
         ? 'Nincs mentett GIF.'
         : kind === 'STATIC'
           ? 'Nincs mentett állókép.'
           : 'Nincs mentett kép.';
   });

   /** "Utolsó 5 GIF", "Utolsó 12 kép". */
   public readonly title = computed(() => {
      const block = this.block();
      const noun = block.imageKind === 'ANIMATED' ? 'GIF' : block.imageKind === 'STATIC' ? 'állókép' : 'kép';
      return `Utolsó ${block.limit || 12} ${noun}`;
   });

   public readonly subtitle = computed(() => {
      const forumId = this.block().forumId;
      if (!forumId) return 'Minden fórum';
      return this.forums().find((forum) => forum.disqusID === forumId)?.name || forumId;
   });

   /** The picture in the viewer, paging through this block's pictures. */
   public async openImage(image: Media, all: Media[]): Promise<void> {
      // Loaded on demand, as in CommentComponent, so the viewer is fetched only when a picture is opened.
      const { MediaModalViewComponent } =
         await import('@components/media/media-modal-view/media-modal-view.component');
      const dialog = this.modal.showModalWindow(MediaModalViewComponent, {}, 'xl', 'Média');
      dialog.setMedia(image, all);
   }

   public thumbnail(image: Media): string {
      return this.mediaData.getSavedMediaSrc(image, true);
   }
}
