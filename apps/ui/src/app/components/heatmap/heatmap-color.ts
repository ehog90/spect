const HUE_SPAN = 210;

const logValue = (count: number) => (count <= 1 ? 0.5 : Math.log2(count));

/** Position (0..1) of a count on the logarithmic scale between `min` and `max`; counts above `max` saturate. */
export function heatmapIntensity(count: number, min: number, max: number): number {
   const low = logValue(min);
   const range = logValue(max) - low;
   if (range <= 0) {
      return 0;
   }
   return Math.min(1, Math.max(0, (logValue(count) - low) / range));
}

/** Blue (low) to red (high). Comma syntax so CSS and three.js both parse it. */
export function heatmapColor(intensity: number): string {
   const hue = HUE_SPAN - Math.round(Math.min(1, Math.max(0, intensity)) * HUE_SPAN);
   return `hsl(${hue}, 85%, 56%)`;
}
