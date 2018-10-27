import { Pipe, PipeTransform } from '@angular/core';
@Pipe({
  name: 'keywordDisplay'
})
export class KeywordDisplayPipe implements PipeTransform {

  public transform(value: string, args?: any): any {
    return value.replace(new RegExp('\n', 'g'), '⤦');
  }

}
