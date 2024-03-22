import { Injectable } from '@angular/core';

@Injectable({
   providedIn: 'root',
})
export class TimezoneService {
   // #region Public Methods (1)

   public resolveCurrentTimezone(fromCache = false): string {
      return Intl.DateTimeFormat().resolvedOptions().timeZone;
   }

   // #endregion Public Methods (1)
}
