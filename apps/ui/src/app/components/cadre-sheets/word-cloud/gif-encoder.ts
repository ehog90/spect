/** One quantized GIF frame: a palette index per pixel and how long it shows, in hundredths of a second. */
export type GifFrame = { indices: Uint8Array; delayCs: number };

export type Rgb = [number, number, number];

/** A 256-step ramp from the background to the text color: the cloud is one color on a flat background. */
export const rampPalette = (background: Rgb, foreground: Rgb): Uint8Array => {
   const palette = new Uint8Array(768);
   for (let i = 0; i < 256; i++) {
      for (let c = 0; c < 3; c++) {
         palette[i * 3 + c] = Math.round(background[c] + ((foreground[c] - background[c]) * i) / 255);
      }
   }
   return palette;
};

/** Maps RGBA pixels onto the ramp by projecting each one onto the background→foreground line. */
export const quantizeToRamp = (
   rgba: Uint8ClampedArray,
   background: Rgb,
   foreground: Rgb,
   levels = 256,
): Uint8Array => {
   const top = Math.max(1, levels - 1);
   const dx = foreground[0] - background[0];
   const dy = foreground[1] - background[1];
   const dz = foreground[2] - background[2];
   const norm = dx * dx + dy * dy + dz * dz || 1;
   const indices = new Uint8Array(rgba.length / 4);
   for (let i = 0, p = 0; i < indices.length; i++, p += 4) {
      const t =
         ((rgba[p] - background[0]) * dx + (rgba[p + 1] - background[1]) * dy + (rgba[p + 2] - background[2]) * dz) /
         norm;
      indices[i] = t <= 0 ? 0 : t >= 1 ? 255 : Math.round((Math.round(t * top) * 255) / top);
   }
   return indices;
};

const lzwCompress = (pixels: Uint8Array): number[] => {
   const CLEAR = 256;
   const END = 257;
   const out: number[] = [];
   let buffer = 0;
   let bits = 0;
   let size = 9;
   let next = 258;
   let dict = new Map<number, number>();
   const output = (code: number) => {
      buffer |= code << bits;
      bits += size;
      while (bits >= 8) {
         out.push(buffer & 255);
         buffer >>>= 8;
         bits -= 8;
      }
      if (next > (1 << size) - 1 && size < 12) {
         size++;
      }
   };
   output(CLEAR);
   let prefix = pixels[0];
   for (let i = 1; i < pixels.length; i++) {
      const k = pixels[i];
      const key = (prefix << 8) | k;
      const found = dict.get(key);
      if (found !== undefined) {
         prefix = found;
         continue;
      }
      output(prefix);
      if (next < 4096) {
         dict.set(key, next++);
      } else {
         output(CLEAR);
         dict = new Map();
         size = 9;
         next = 258;
      }
      prefix = k;
   }
   output(prefix);
   output(END);
   if (bits > 0) {
      out.push(buffer & 255);
   }
   return out;
};

/** Encodes looping GIF89a with one global palette. */
export const encodeGif = (width: number, height: number, palette: Uint8Array, frames: GifFrame[]): Blob => {
   const bytes: number[] = [];
   const word = (value: number) => bytes.push(value & 255, (value >> 8) & 255);
   bytes.push(...'GIF89a'.split('').map((c) => c.charCodeAt(0)));
   word(width);
   word(height);
   bytes.push(0xf7, 0, 0);
   bytes.push(...palette);
   // Loop forever.
   bytes.push(0x21, 0xff, 11, ...'NETSCAPE2.0'.split('').map((c) => c.charCodeAt(0)), 3, 1, 0, 0, 0);
   for (const frame of frames) {
      bytes.push(0x21, 0xf9, 4, 0);
      word(Math.max(2, frame.delayCs));
      bytes.push(0, 0);
      bytes.push(0x2c);
      word(0);
      word(0);
      word(width);
      word(height);
      bytes.push(0, 8);
      const data = lzwCompress(frame.indices);
      for (let i = 0; i < data.length; i += 255) {
         const chunk = data.slice(i, i + 255);
         bytes.push(chunk.length, ...chunk);
      }
      bytes.push(0);
   }
   bytes.push(0x3b);
   return new Blob([new Uint8Array(bytes)], { type: 'image/gif' });
};

/** Collects frames as they come, quantized at once, and encodes them at the end. Runs in the worker. */
export class GifAccumulator {
   private readonly frames: { indices: Uint8Array; time: number }[] = [];
   private readonly palette: Uint8Array;

   constructor(
      private readonly width: number,
      private readonly height: number,
      private readonly background: Rgb,
      private readonly foreground: Rgb,
      private readonly levels: number,
   ) {
      this.palette = rampPalette(background, foreground);
   }

   public add(rgba: Uint8ClampedArray, time: number) {
      const indices = quantizeToRamp(rgba, this.background, this.foreground, this.levels);
      const previous = this.frames[this.frames.length - 1]?.indices;
      // An unchanged frame only extends the one before it.
      if (previous && previous.length === indices.length && previous.every((value, i) => value === indices[i])) {
         return;
      }
      this.frames.push({ indices, time });
   }

   public finish(endTime: number, holdMs: number): Blob {
      const frames: GifFrame[] = this.frames.map((frame, i) => {
         const nextTime = i + 1 < this.frames.length ? this.frames[i + 1].time : endTime + holdMs;
         return { indices: frame.indices, delayCs: Math.round((nextTime - frame.time) / 10) };
      });
      return encodeGif(this.width, this.height, this.palette, frames);
   }
}
