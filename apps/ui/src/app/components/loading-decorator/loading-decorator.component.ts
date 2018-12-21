import { Component, Input } from "@angular/core";

import { IStreamMonitor } from "../../rx-extensions";

@Component({
  selector: "regor-loading-decorator",
  templateUrl: "./loading-decorator.component.html",
  styleUrls: ["./loading-decorator.component.scss"]
})
export class LoadingDecoratorComponent {
  @Input()
  public streamMonitor: IStreamMonitor;
  @Input()
  public fullWidth = true;
}
