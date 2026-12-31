/** Hours in "1 hónap", the longest step. */
export const MONTH_HOURS = 24 * 30;

/** The steps of the "Időszak" sliders: roughly log-spaced, so short windows get finer steps; up to one month. */
export const HOUR_STEPS = [6, 9, 12, 18, 24, 36, 48, 72, 96, 120, 168, 240, 336, 504, MONTH_HOURS];

/** The index of the step closest to `hours`. */
export function nearestHourIndex(hours: number): number {
   return HOUR_STEPS.reduce(
      (best, step, index) => (Math.abs(step - hours) < Math.abs(HOUR_STEPS[best] - hours) ? index : best),
      0,
   );
}

/** "6 óra", "2 nap", "1 hét", "1 hónap". */
export function formatHours(hours: number): string {
   if (hours === MONTH_HOURS) return '1 hónap';
   if (hours < 24) return `${hours} óra`;
   if (hours % 168 === 0) return `${hours / 168} hét`;
   if (hours % 24 === 0) return `${hours / 24} nap`;
   return `${Math.floor(hours / 24)} nap ${hours % 24} óra`;
}
