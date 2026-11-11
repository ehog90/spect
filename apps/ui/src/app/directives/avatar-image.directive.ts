import {
   DestroyRef,
   Directive,
   ElementRef,
   afterNextRender,
   computed,
   inject,
   input,
   linkedSignal,
   signal,
} from '@angular/core';
import { AvatarPalette } from '@app/utils/avatar-palette';
import { AvatarPaletteService } from '@services/avatar-palette.service';
import { ViewportObserverService } from '@services/viewport-observer.service';

/**
 * Lazy-loads a user's avatar into the host `<img>` once it nears the viewport, and reads the
 * picture's dark/light palette after it has loaded. `palette()` stays null until then, or if
 * the picture cannot be read, so consumers can keep their default styling.
 */
@Directive({
   selector: 'img[regorAvatar]',
   exportAs: 'regorAvatar',
   host: {
      decoding: 'async',
      '[attr.src]': 'src()',
      '(load)': 'onLoad()',
   },
})
export class AvatarImageDirective {
   private readonly image = inject<ElementRef<HTMLImageElement>>(ElementRef).nativeElement;
   private readonly paletteService = inject(AvatarPaletteService);
   private readonly nearViewport = signal(false);

   public readonly userName = input<string | null | undefined>(null, { alias: 'regorAvatar' });
   public readonly src = computed(() => {
      const userName = this.userName();
      return this.nearViewport() && userName ? `/avatars/${encodeURIComponent(userName)}.jpg` : null;
   });
   private readonly loadedState = linkedSignal({ source: this.src, computation: () => false });
   private readonly paletteState = linkedSignal<string | null | undefined, AvatarPalette | null>({
      source: this.userName,
      computation: (userName) => (userName ? this.paletteService.forUser(userName) : null),
   });
   public readonly loaded = this.loadedState.asReadonly();
   public readonly palette = this.paletteState.asReadonly();

   constructor() {
      const viewportObserver = inject(ViewportObserverService);
      let cancelObservation: (() => void) | undefined;
      afterNextRender(() => {
         cancelObservation = viewportObserver.whenNearViewport(this.image, () => this.nearViewport.set(true));
      });
      inject(DestroyRef).onDestroy(() => cancelObservation?.());
   }

   protected onLoad(): void {
      const palette = this.paletteService.fromImage(this.image);
      const userName = this.userName();
      if (userName) {
         this.paletteService.rememberUser(userName, palette);
      }
      this.paletteState.set(palette);
      this.loadedState.set(true);
   }
}
