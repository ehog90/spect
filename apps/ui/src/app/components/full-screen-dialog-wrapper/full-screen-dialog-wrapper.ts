import { PlatformLocation } from '@angular/common';
import {
  Component,
  ComponentFactoryResolver,
  HostListener,
  OnDestroy,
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
export class FullScreenDialogWrapperComponent implements OnInit, OnDestroy {
  @ViewChild("viewContainer", { read: ViewContainerRef })
  public viewContainer: ViewContainerRef;

  constructor(
    public bsModalRef: BsModalRef,
    private location: PlatformLocation,
    private componentFactoryResolver: ComponentFactoryResolver
  ) {}

  @HostListener('window:popstate', ['$event'])
  public onPopState(event) {
  }

  public ngOnInit() {
    // this.location.pushState(null, "modal_" + Date.now, null);
  }

  public ngOnDestroy() {
    // this.location.back();
  }

  public close() {
    this.bsModalRef.hide();
  }

  public addComponent<T>(component): T {
    this.viewContainer.clear();
    const factory = this.componentFactoryResolver.resolveComponentFactory(
      component
    );
    return this.viewContainer.createComponent(factory).instance as T;
  }
}
