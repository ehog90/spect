import {Pipe, PipeTransform} from '@angular/core';

@Pipe({
  name: 'reputation'
})
export class ReputationPipe implements PipeTransform {

  public transform(value: string, args?: any): any {
    if (value.indexOf('Low') > -1) {
      return 'anyacsony - troll';
    } else if (value.indexOf('Average') > -1) {
      return 'átlagos';
    } else {
      return 'magas';
    }
  }

}
