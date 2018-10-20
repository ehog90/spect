import {Pipe, PipeTransform} from '@angular/core';

@Pipe({
  name: 'reputation'
})
export class ReputationPipe implements PipeTransform {

  public transform(value: string, args?: any): any {
    switch (value) {
      case 'High':
        return 'magas';
      case 'Average':
        return 'átlagos';
      case 'Low':
        return 'alacsony';
    }
  }

}
