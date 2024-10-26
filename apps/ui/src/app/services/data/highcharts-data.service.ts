import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { defaultHttpErrorHandlingToastr } from '@rx/toastr-http-error-handler';
import { ToastrService } from 'ngx-toastr';
import { Observable } from 'rxjs';

import { IHighchartsForumData } from './../../interfaces';

@Injectable({
   providedIn: 'root',
})
export class HighchartsDataService {
   private http = inject(HttpClient);
   private toastr = inject(ToastrService);

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   constructor() {}

   public getForumStatistics(hours = 24): Observable<IHighchartsForumData[]> {
      return this.http
         .get<IHighchartsForumData[]>(`/api/highcharts/forums`, {
            params: { hours: hours.toString() },
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }
}
