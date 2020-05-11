import { Injectable } from '@angular/core';
import * as moment from 'moment-timezone';

@Injectable({
   providedIn: 'root',
})
export class TimezoneService {
   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public resolveCurrentTimezone(fromCache: boolean = false): string {
      return moment.tz.guess(fromCache);
   }

   // #endregion Public Methods (1)
}
