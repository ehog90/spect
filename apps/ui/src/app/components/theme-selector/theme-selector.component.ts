import { Component, Input, OnInit } from "@angular/core";

@Component({
  selector: "regor-theme-selector",
  templateUrl: "./theme-selector.component.html",
  styleUrls: ["./theme-selector.component.scss"]
})
export class ThemeSelectorComponent implements OnInit {
  @Input()
  public foregroundColor = "white";

  @Input()
  public backgroundColor = "red";

  @Input()
  public name: string;

  constructor() {}

  public ngOnInit() {}
}
