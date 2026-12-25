import { Signal, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import type { VoteShades } from '@app/types/vote.type';
import { ThemeService } from '@services/theme.service';

const PRIMARY_FALLBACK = '#ff9d00';
const WHITE = 255;
const BLACK = 0;

/** Reads `#rgb`, `#rrggbb` and `rgb(r g b)` / `rgb(r, g, b)`, the formats of the theme and avatar colours. */
function channels(color: string): number[] {
   const value = color.trim();
   if (value.startsWith('#')) {
      const hex = value.length === 4 ? value.replace(/[0-9a-f]/gi, '$&$&') : value;
      return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
   }
   return (value.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
}

/**
 * Upvotes are a lighter and downvotes a darker tone of the theme colour. On a light surface both are shifted towards
 * black, so the upvote numbers stay readable. The soft tones are for received votes.
 */
export function voteShades(base: string, onLightSurface: boolean): VoteShades {
   let rgb = channels(base);
   if (rgb.length !== 3 || rgb.some(Number.isNaN)) {
      rgb = channels(PRIMARY_FALLBACK);
   }
   const tone = (towards: number, share: number) =>
      rgb.map((channel) => Math.round(channel + (towards - channel) * share)).join(', ');
   const up = onLightSurface ? tone(WHITE, 0.2) : tone(WHITE, 0.45);
   const down = onLightSurface ? tone(BLACK, 0.45) : tone(BLACK, 0.3);
   return {
      up: `rgb(${up})`,
      down: `rgb(${down})`,
      upSoft: `rgba(${up}, 0.5)`,
      downSoft: `rgba(${down}, 0.6)`,
   };
}

/**
 * The vote tones of the current theme, or of `accent` (the avatar colour of a tinted cadre sheet, whose surface is
 * dark in both themes). Follows theme changes.
 */
export function injectVoteShades(accent: () => string | null = () => null): Signal<VoteShades> {
   const theme = toSignal(inject(ThemeService).themeChanged);
   return computed(() => {
      theme();
      const root = document.documentElement;
      const tint = accent();
      const base = tint || getComputedStyle(root).getPropertyValue('--bs-primary');
      return voteShades(base, !tint && root.classList.contains('light'));
   });
}
