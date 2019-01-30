import {
  Component,
  ComponentFactoryResolver,
  OnInit,
  ViewChild,
  ViewContainerRef
} from "@angular/core";
import { BsModalRef } from "ngx-bootstrap";

@Component({
  selector: "regor-full-screen-dialog-wrapper",
  templateUrl: "./full-screen-dialog-wrapper.component.html",
  styleUrls: ["./full-screen-dialog-wrapper.component.scss"]
})
export class FullScreenDialogWrapperComponent implements OnInit {
  @ViewChild("viewContainer", { read: ViewContainerRef })
  public viewContainer: ViewContainerRef;

  constructor(
    public bsModalRef: BsModalRef,
    private componentFactoryResolver: ComponentFactoryResolver
  ) {}

  public ngOnInit() {}

  public addComponent<T>(component): T {
    this.viewContainer.clear();
    const factory = this.componentFactoryResolver.resolveComponentFactory(
      component
    );
    return this.viewContainer.createComponent(factory).instance as T;
  }
}
