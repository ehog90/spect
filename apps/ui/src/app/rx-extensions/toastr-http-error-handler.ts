import { HttpErrorResponse } from '@angular/common/http';
import { ToastrService } from 'ngx-toastr';
import { Observable } from 'rxjs';

export function defaultHttpErrorHandlingToastr<T>(toastr: ToastrService) {
   return (source$: Observable<T>): Observable<T> =>
      new Observable<T>((observer) => {
         const wrapper = {
            next: (value: T) => {
               observer.next(value);
            },
            error: (error: HttpErrorResponse) => {
               toastr.error(
                  `${error.statusText} (${error.url || 'Ismeretlen URL'})`,
                  `Hiba: ${error.status}`,
               );
               observer.error(error);
            },
            complete: () => {
               observer.complete();
            },
         };
         return source$.subscribe(wrapper);
      });
}
