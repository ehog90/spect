import { Injectable } from "@angular/core";
import { ToastrService } from "ngx-toastr";
import { throwError, Observable } from "rxjs";
import { catchError, tap } from "rxjs/operators";

import { IUser } from "../interfaces";
import { BackendService } from "./backend.service";

@Injectable({
  providedIn: "root"
})
export class UserManagementService {
  constructor(
    private backendService: BackendService,
    private toastr: ToastrService
  ) {}

  public addUserToWatchList(userId: string): Observable<IUser> {
    return this.backendService.watchUser(userId).pipe(
      catchError((error) => {
        this.toastr.error(
          error.status === 500
            ? "A falhasználó már a figyeltek között szerepel!"
            : this.formatError(error),
          "Figyelési listához adás sikertelen!"
        );
        return throwError(error);
      }),
      tap((result) =>
        this.toastr.success(
          "Felhasználó a figyeltekhez adva!",
          result.lastKnownNames.displayName
        )
      )
    );
  }

  public removeUserFromWatchList(userId: string): Observable<IUser> {
    return this.backendService.unwatchUser(userId).pipe(
      catchError((error) => {
        this.toastr.error(
          this.formatError(error),
          "Figyelési listáról törlés sikertelen!"
        );
        return throwError(error);
      }),
      tap((result) =>
        this.toastr.success(
          "Felhasználó eltávolítva a figyelési listáról!",
          result ? result.lastKnownNames.displayName : ""
        )
      )
    );
  }

  public blockUser(userId: string): Observable<IUser> {
    return this.backendService.blockUser(userId).pipe(
      catchError((error) => {
        this.toastr.error(this.formatError(error), "Blokkolás sikertelen!");
        return throwError(error);
      }),
      tap((result) =>
        this.toastr.success(
          "Felhasználó blokkolva!",
          result ? result.lastKnownNames.displayName : ""
        )
      )
    );
  }

  public unblockUser(userId: string): Observable<IUser> {
    return this.backendService.unblockUser(userId).pipe(
      catchError((error) => {
        this.toastr.error(
          this.formatError(error),
          "Blokkolás feloldása sikertelen!"
        );
        return throwError(error);
      }),
      tap((result) =>
        this.toastr.success(
          "Blokkolás feloldva!",
          result.lastKnownNames.displayName
        )
      )
    );
  }

  private formatError(error): string {
    let errorMessage = "";
    if (error.message) {
      errorMessage += error.message;
    }
    if (error.error) {
      errorMessage += ` (${error.error})`;
    }
    return errorMessage ? errorMessage : "Ismeretlen hiba";
  }
}
