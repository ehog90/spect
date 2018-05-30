import {Pipe, PipeTransform} from '@angular/core';

@Pipe({
  name: 'commentHeader'
})
export class CommentHeaderPipe implements PipeTransform {

  public transform(value: string, args?: any): any {
    if (!value || typeof value !== 'string') {
      return value;
    }
    return value.length > 70 ? value.substr(0, 70) + '…' : value;
  }

}
