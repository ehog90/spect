/**
 * Hungarian relative time label: "most", "5 perce", "2 órája", "3 napja".
 */
export function agoLabel(value: Date | string | null | undefined, now: number = Date.now()): string {
   if (!value) {
      return '';
   }
   const seconds = Math.max(0, (now - new Date(value).getTime()) / 1000);
   if (!Number.isFinite(seconds)) {
      return '';
   }
   if (seconds < 60) {
      return 'most';
   }
   const minutes = Math.floor(seconds / 60);
   if (minutes < 60) {
      return `${minutes} perce`;
   }
   const hours = Math.floor(minutes / 60);
   if (hours < 24) {
      return `${hours} órája`;
   }
   return `${Math.floor(hours / 24)} napja`;
}
