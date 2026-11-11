import { Injectable } from '@angular/core';
import { AvatarPalette, extractAvatarPalette } from '@app/utils/avatar-palette';

const SAMPLE_SIZE = 32;
const MAX_CACHE_ENTRIES = 500;
const MAX_USER_CACHE_ENTRIES = 500;

/** Reads dominant dark/light colours from loaded avatar images, cached per image URL and per user. */
@Injectable({ providedIn: 'root' })
export class AvatarPaletteService {
   private readonly cache = new Map<string, AvatarPalette | null>();
   private readonly userCache = new Map<string, AvatarPalette | null>();
   private canvas: HTMLCanvasElement | null = null;

   /** The palette remembered for a user, available before their avatar has loaded; null if unknown. */
   public forUser(userName: string): AvatarPalette | null {
      return this.userCache.get(userName) ?? null;
   }

   public rememberUser(userName: string, palette: AvatarPalette | null): void {
      this.userCache.delete(userName);
      this.userCache.set(userName, palette);
      if (this.userCache.size > MAX_USER_CACHE_ENTRIES) {
         this.userCache.delete(this.userCache.keys().next().value);
      }
   }

   public fromImage(image: HTMLImageElement): AvatarPalette | null {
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

   private extract(image: HTMLImageElement): AvatarPalette | null {
      const context = this.getContext();
      if (!context) {
         return null;
      }
      try {
         context.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
         return extractAvatarPalette(context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data, SAMPLE_SIZE);
      } catch {
         // A cross-origin image without CORS taints the canvas; fall back to the default styling.
         return null;
      }
   }

   /**
    * Reuses one canvas. Assigning the size resets its bitmap and clears any taint left by an earlier
    * cross-origin image, so one bad avatar cannot make every later avatar fail.
    */
   private getContext(): CanvasRenderingContext2D | null {
      if (!this.canvas) {
         this.canvas = document.createElement('canvas');
         this.canvas.width = SAMPLE_SIZE;
         this.canvas.height = SAMPLE_SIZE;
      } else {
         this.canvas.width = SAMPLE_SIZE;
      }
      return this.canvas.getContext('2d', { willReadFrequently: true });
   }
}
