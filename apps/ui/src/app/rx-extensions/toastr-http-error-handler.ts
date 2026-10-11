import { HttpErrorResponse } from '@angular/common/http';
import { ToastService } from '@services/toast.service';
import { Observable } from 'rxjs';

export function defaultHttpErrorHandlingToastr<T>(toastr: ToastService) {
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
