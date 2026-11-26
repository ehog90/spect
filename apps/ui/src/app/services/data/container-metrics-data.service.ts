import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { ContainerHistoryResponse } from '@app/types/container-metrics.type';
import { Observable } from 'rxjs';

@Injectable({
   providedIn: 'root',
})
export class ContainerMetricsDataService {
   private readonly http = inject(HttpClient);

   /**
    * Samples of the last `hours` (1–168), averaged into buckets. The server picks a resolution that keeps every
    * replica at about 500 points. Errors are left to the caller, which shows them in place.
    */
   public getHistory(hours: number): Observable<ContainerHistoryResponse> {
      return this.http.get<ContainerHistoryResponse>('/api/container-metrics/history', {
         params: new HttpParams().set('hours', hours),
      });
   }
}
