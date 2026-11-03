import { Injectable } from '@angular/core';
import { IAvatarPalette, extractAvatarPalette } from '@app/utils/avatar-palette';

const SAMPLE_SIZE = 32;
const MAX_CACHE_ENTRIES = 500;

/** Reads dominant dark/light colours from loaded avatar images, cached per image URL. */
@Injectable({ providedIn: 'root' })
export class AvatarPaletteService {
   private readonly cache = new Map<string, IAvatarPalette | null>();
   private context: CanvasRenderingContext2D | null = null;

   public fromImage(image: HTMLImageElement): IAvatarPalette | null {
      const key = image.currentSrc || image.src;
      if (!key || !image.complete || image.naturalWidth === 0) {
         return null;
      }
      if (this.cache.has(key)) {
         return this.cache.get(key);
      }

      const palette = this.extract(image);
      if (this.cache.size >= MAX_CACHE_ENTRIES) {
         this.cache.delete(this.cache.keys().next().value);
      }
      this.cache.set(key, palette);
      return palette;
   }

   private extract(image: HTMLImageElement): IAvatarPalette | null {
      const context = this.getContext();
      if (!context) {
         return null;
      }
      try {
         context.clearRect(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
         context.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
         return extractAvatarPalette(context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data);
      } catch {
         // A cross-origin image without CORS taints the canvas; fall back to the default styling.
         return null;
      }
   }

   private getContext(): CanvasRenderingContext2D | null {
      if (!this.context) {
         const canvas = document.createElement('canvas');
         canvas.width = SAMPLE_SIZE;
         canvas.height = SAMPLE_SIZE;
         this.context = canvas.getContext('2d', { willReadFrequently: true });
      }
      return this.context;
   }
}
