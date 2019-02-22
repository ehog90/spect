import { Component, EventEmitter, Input, Output } from '@angular/core';

import { IVisualData } from '../../interfaces';
import { IStreamMonitor } from '../../rx-extensions';

declare const window;

@Component({
  selector: "regor-rounded-button-fontawesome",
  templateUrl: "./rounded-button-fontawesome.component.html",
  styleUrls: ["./rounded-button-fontawesome.component.scss"]
})
export class RoundedButtonFontawesomeComponent {
  @Output()
  public action = new EventEmitter();
  @Input()
  public faIcon = "comment";
  @Input()
  public tooltip: string;
  @Input()
  public href: string;
  @Input()
  public streamMonitor: IStreamMonitor;
  @Input() public visualData: IVisualData;
  @Input() public invert = false;

  public openHref() {
    window.open(this.href, "_blank");
  }
}
