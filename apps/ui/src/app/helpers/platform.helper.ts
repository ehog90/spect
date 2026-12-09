/**
 * True on iPhone, iPod and iPad, including iPadOS, which reports a desktop Mac user agent but has a touch screen.
 */
export function isIos(): boolean {
   if (typeof navigator === 'undefined') return false;
   const ua = navigator.userAgent || '';
   return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}
