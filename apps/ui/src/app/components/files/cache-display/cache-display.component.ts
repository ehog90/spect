import { Component, Input } from '@angular/core';

@Component({
  selector: "regor-cache-display",
  templateUrl: "./cache-display.component.html",
  styleUrls: ["./cache-display.component.scss"]
})
export class CacheDisplayComponent {
  @Input()
  public time: string | Date | null;
}
