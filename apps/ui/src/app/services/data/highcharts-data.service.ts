import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { defaultHttpErrorHandlingToastr } from '@rx/toastr-http-error-handler';
import { ToastrService } from 'ngx-toastr';
import { Observable } from 'rxjs';

import { IHighchartsForumData } from './../../interfaces';

@Injectable({
   providedIn: 'root',
})
export class HighchartsDataService {
   constructor(private http: HttpClient, private toastr: ToastrService) {}

   public getForumStatistics(hours: number = 24, slug: string = ''): Observable<IHighchartsForumData[]> {
      return this.http
         .get<IHighchartsForumData[]>(`/api/highcharts/forums`, { params: { slug, hours: hours.toString() } })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }
}
