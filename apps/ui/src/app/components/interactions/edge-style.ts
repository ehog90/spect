/**
 * Thickness factor (0..~1.5) for a line carrying `weight` of `maxWeight` interactions.
 * At `influence` 1 it follows sqrt(share); at 0 every line gets the same mid-weight
 * factor; above 1 the difference between busy and quiet lines is exaggerated.
 */
export function edgeCountFactor(weight: number, maxWeight: number, influence: number): number {
   const share = Math.sqrt(Math.max(0, weight) / Math.max(1, maxWeight));
   return Math.max(0, 0.5 + influence * (share - 0.5));
}
