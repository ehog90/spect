import {Injectable} from '@angular/core';

import * as moment from "moment-timezone";

@Injectable({
  providedIn: 'root'
})
export class TimezoneService {

  public resolveCurrentTimezone(fromCache: boolean = false): string {
    return moment.tz.guess(fromCache);
  }

  constructor() {
  }
}

