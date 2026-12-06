import { Injectable, signal } from '@angular/core';

/** Where the full-screen pages (SPECT.AI) lead back to: the last page of the classic shell, else the main screen. */
@Injectable({ providedIn: 'root' })
export class ShellReturnService {
   private readonly last = signal('/main');
   public readonly url = this.last.asReadonly();

   /** Called on every navigation; pages of the shell are remembered. */
   public visited(url: string): void {
      if (!isFullScreen(url)) this.last.set(url);
   }
}

function isFullScreen(url: string): boolean {
   return /^\/chat(?:[/?#]|$)/.test(url);
}
