import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { IEssentialData } from '@app/interfaces';
import { defaultHttpErrorHandlingToastr } from '@rx/toastr-http-error-handler';
import { ToastrService } from 'ngx-toastr';
import { Observable } from 'rxjs';
import { shareReplay } from 'rxjs/operators';

@Injectable({
   providedIn: 'root'
})
export class EssentialDataService {
   // #region Properties (2)

   private essentialData: Observable<IEssentialData> | null;

   // #endregion Properties (2)

   // #region Constructors (1)

   constructor(private http: HttpClient, private toastr: ToastrService) {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public invalidateEssentialData() {
      this.essentialData = null;
   }

   public getEssentialData(): Observable<IEssentialData> {
      if (!this.essentialData) {
         this.essentialData = this.http
            .get<IEssentialData>(`/api/essential/all`)
            .pipe(defaultHttpErrorHandlingToastr(this.toastr))
            .pipe(shareReplay(1));
      }
      return this.essentialData;
   }

   // #endregion Public Methods (1)
}
