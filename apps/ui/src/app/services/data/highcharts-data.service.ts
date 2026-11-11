import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { defaultHttpErrorHandlingToastr } from '@rx/toastr-http-error-handler';
import { ToastService } from '@services/toast.service';
import { Observable } from 'rxjs';

import { OutdatedUsersSnapshotHighcharts } from '@app/types/backfill.type';
import { HighchartsForumData } from '@app/types/chart.type';

@Injectable({
   providedIn: 'root',
})
export class HighchartsDataService {
   private http = inject(HttpClient);
   private toastr = inject(ToastService);

   constructor() {}

   public getForumStatistics(hours = 24): Observable<HighchartsForumData[]> {
      return this.http
         .get<HighchartsForumData[]>(`/api/highcharts/forums`, {
            params: { hours: hours.toString() },
         })
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public getOutdatedUsersSnapshotSeries(): Observable<OutdatedUsersSnapshotHighcharts> {
      return this.http
         .get<OutdatedUsersSnapshotHighcharts>(`/api/outdated-users-snapshots/highcharts`)
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }
}
