import { Component, ElementRef, effect, input, output, viewChild } from '@angular/core';
import { ImageSize } from '@app/types/media.type';

/**
 * Renders the first (still) frame of an image — including animated GIF/WebP —
 * by painting it onto a canvas. Works cross-origin: the canvas becomes tainted
 * (pixel export is blocked), but drawing and displaying it is allowed.
 *
 * Display modes via host classes:
 * - `still-cover`: fills the host like `background-size: cover`
 * - `still-contain`: scales like an `<img>` honoring the host's max-width/max-height
 * - `still-fill`: fills the host like `object-fit: contain`, so the host's box never depends on the image
 */
@Component({
   selector: 'regor-still-image',
   template: `<canvas #canvas></canvas>`,
   styles: [
      `
         :host {
            display: block;
         }

         canvas {
            display: block;
         }

         :host(.still-cover) {
            width: 100%;
            height: 100%;
         }

         :host(.still-cover) canvas {
            width: 100%;
            height: 100%;
            object-fit: cover;
         }

         :host(.still-contain) {
            overflow: hidden;
         }

         :host(.still-contain) canvas {
            max-width: 100%;
            max-height: inherit;
         }

         :host(.still-fill) {
            width: 100%;
            height: 100%;
         }

         :host(.still-fill) canvas {
            width: 100%;
            height: 100%;
            object-fit: contain;
         }
      `,
   ],
})
export class StillImageComponent {
   // #region Properties (2)

   public src = input.required<string>();

   // Emits once the frame is painted (with the natural size), or null when the image fails to load,
   // so the caller can hide its spinner.
   public settled = output<ImageSize | null>();

   private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

   // #endregion Properties (2)

   // #region Constructors (1)

   constructor() {
      effect(() => this.paintStillFrame(this.src()));
   }

   // #endregion Constructors (1)

   // #region Private Methods (1)

   private paintStillFrame(src: string): void {
      const canvas = this.canvasRef().nativeElement;
      const image = new Image();
      image.onload = () => {
         canvas.width = image.naturalWidth;
         canvas.height = image.naturalHeight;
         canvas.getContext('2d')?.drawImage(image, 0, 0);
         this.settled.emit({ width: image.naturalWidth, height: image.naturalHeight });
      };
      image.onerror = () => this.settled.emit(null);
      image.src = src;
   }

   // #endregion Private Methods (1)
}
