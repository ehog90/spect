import {HttpErrorResponse} from '@angular/common/http';
import { Injectable } from '@angular/core';
import {IAuthor} from '../interfaces';
import {BackendService} from './backend.service';

@Injectable()
export class EntityService {

  constructor(private backendService: BackendService) {
  }

  public addNewUser(author: IAuthor) {
    const userName = prompt('Felhasználó elnevezése', author.userName);
    if (userName == null) {
      alert('A felhasználó nem került a figyelési listára.');
      return;
    }
    this.backendService.addUser(author.userId, userName).subscribe(x => {
    }, (error: HttpErrorResponse) => {
      let errorMessage = 'Ismeretlen hiba!';
      if (error.status === 500) {
        errorMessage = 'Ez a felhasználó már a figyeltek között szerepel!';
      }
      alert(errorMessage);
    });
  }
}
