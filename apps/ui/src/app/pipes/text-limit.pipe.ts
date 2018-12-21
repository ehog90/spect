import { Pipe, PipeTransform } from "@angular/core";

@Pipe({
  name: "textLimit"
})
export class TextLimitPipe implements PipeTransform {
  public transform(value: string, length: number): any {
    length = length ? length : 50;
    if (value && value.length > length) {
      return value.substr(0, length) + "…";
    }
    return value;
  }
}
