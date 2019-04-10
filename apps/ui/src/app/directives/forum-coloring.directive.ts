import { Directive, ElementRef, Input } from "@angular/core";
import { IVisualData } from "@app/interfaces";


@Directive({
  selector: "[regorForumColoring]"
})
export class ForumColoringDirective {
  constructor(private element: ElementRef) {}

  @Input()
  public set bgColor(value: string) {
    if (!value) {
      return;
    }
    this.element.nativeElement.style.backgroundColor = value;
  }

  @Input()
  public set bgColorOpaque(value: string) {
    if (!value) {
      return;
    }
    this.element.nativeElement.style.backgroundColor = value + "DD";
  }

  @Input()
  public set fgColor(value: string) {
    if (!value) {
      return;
    }
    this.element.nativeElement.style.color = value;
  }

  @Input()
  public set brColor(value: string) {
    if (!value) {
      return;
    }
    this.element.nativeElement.style.borderColor = `${value}`;
  }

  @Input()
  public set visualData(value: IVisualData) {
    if (!value) {
      return;
    }
    this.bgColor = value.backgroundColor;
    this.fgColor = value.foregroundColor;
  }
}
