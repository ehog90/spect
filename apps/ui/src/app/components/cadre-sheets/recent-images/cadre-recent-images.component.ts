import {
   ChangeDetectionStrategy,
   Component,
   DestroyRef,
   ElementRef,
   afterNextRender,
   inject,
   input,
   signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import type { Media } from '@app/types/media.type';
import { MediaDataService } from '@services/data/media-data.service';
import { ModalWindowService } from '@services/modal-window.service';
import { EMPTY, catchError, distinctUntilChanged, filter, scan, switchMap, tap } from 'rxjs';
import { MediaItemComponent } from '../../media/media-item/media-item.component';
import { MediaModalViewComponent } from '../../media/media-modal-view/media-modal-view.component';

const MIN_COLUMN_PX = 2.8 * 16;
const GAP_PX = 0.25 * 16;
const ROWS = 2;
const RESIZE_DEBOUNCE_MS = 200;

/** The user's newest saved images: two full rows, whatever the width. The height is the same in every state. */
@Component({
   selector: 'regor-cadre-recent-images',
   templateUrl: './cadre-recent-images.component.html',
   styleUrl: './cadre-recent-images.component.scss',
   imports: [MediaItemComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CadreRecentImagesComponent {
   private readonly mediaDataService = inject(MediaDataService);
   private readonly modalWindowService = inject(ModalWindowService);
   private readonly destroyRef = inject(DestroyRef);
   private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);

   public readonly userId = input.required<string>();

   protected readonly images = signal<Media[]>([]);
   protected readonly loaded = signal(false);
   /** As many as fit in the two rows; zero until measured. */
   private readonly count = signal(0);

   constructor() {
      toObservable(this.count)
         .pipe(
            filter((count) => count > 0),
            distinctUntilChanged(),
            tap((count) => this.images.update((images) => images.slice(0, count))),
            filter((count) => this.images().length < count),
            switchMap((count) =>
               this.mediaDataService.getSavedMediaByUserIdStream(this.userId(), 'ALL', 'ALL', count).pipe(
                  scan((images: Media[], image: Media) => [...images, image], []),
                  tap({
                     next: (images) => this.images.set(images),
                     complete: () => this.loaded.set(true),
                  }),
                  catchError(() => {
                     this.loaded.set(true);
                     return EMPTY;
                  }),
               ),
            ),
            takeUntilDestroyed(),
         )
         .subscribe();

      afterNextRender(() => this.measureColumns());
   }

   protected openImage(media: Media): void {
      const modal = this.modalWindowService.showModalWindow<MediaModalViewComponent>(
         MediaModalViewComponent,
         {},
         'xl',
         'Kép',
      );
      modal.setMedia(media, this.images());
   }

   private measureColumns(): void {
      const element = this.elementRef.nativeElement;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const measure = () => {
         const columns = Math.max(1, Math.floor((element.clientWidth + GAP_PX) / (MIN_COLUMN_PX + GAP_PX)));
         this.count.set(columns * ROWS);
      };
      measure();
      const observer = new ResizeObserver(() => {
         clearTimeout(timer);
         timer = setTimeout(measure, RESIZE_DEBOUNCE_MS);
      });
      observer.observe(element);
      this.destroyRef.onDestroy(() => {
         clearTimeout(timer);
         observer.disconnect();
      });
   }
}
