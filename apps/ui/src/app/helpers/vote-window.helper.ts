import type { VoteWindowPreset } from '@app/types/vote.type';

/** Slider steps of a look-back window in hours: half days first, then every day up to the API's 31. */
export const VOTE_WINDOW_STEPS: readonly number[] = [
   6,
   12,
   ...Array.from({ length: 31 }, (_, day) => (day + 1) * 24),
];

export const DEFAULT_VOTE_WINDOW_HOURS = 7 * 24;

export function voteWindowLabel(hours: number): string {
   if (hours <= 24) {
      return `${hours} óra`;
   }
   const days = hours / 24;
   return days % 7 === 0 && days <= 21 ? `${days / 7} hét` : `${days} nap`;
}

export const VOTE_WINDOW_PRESETS: readonly VoteWindowPreset[] = [6, 12, 24, 72, 168, 336, 504, 744].map(
   (hours) => ({ hours, label: voteWindowLabel(hours) }),
);
