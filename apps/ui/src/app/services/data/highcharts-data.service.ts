import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { defaultHttpErrorHandlingToastr } from '@rx/toastr-http-error-handler';
import { ToastService } from '@services/toast.service';
import { Observable } from 'rxjs';

import { IHighchartsForumData } from './../../interfaces';

@Injectable({
   providedIn: 'root',
})
export class HighchartsDataService {
   private http = inject(HttpClient);
   private toastr = inject(ToastService);

   constructor() {}

   public getForumStatistics(hours = 24): Observable<IHighchartsForumData[]> {
      return this.http
         .get<IHighchartsForumData[]>(`/api/highcharts/forums`, {
            params: { hours: hours.toString() },
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }
}
