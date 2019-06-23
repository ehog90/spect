import { PlatformLocation } from "@angular/common";
import {
  Component,
  ComponentFactoryResolver,
  HostListener,
  OnDestroy,
  OnInit,
  ViewChild,
  ViewContainerRef
} from "@angular/core";
import { Router } from "@angular/router";
import { ObservableComponent } from "@components-base/observable.component";
import { BsModalRef, BsModalService } from "ngx-bootstrap";

@Component({
  selector: "regor-full-screen-dialog-wrapper",
  templateUrl: "./full-screen-dialog-wrapper.component.html",
  styleUrls: ["./full-screen-dialog-wrapper.component.scss"]
})
export class FullScreenDialogWrapperComponent extends ObservableComponent
  implements OnInit, OnDestroy {
  constructor(
    public bsModalRef: BsModalRef,
    public bsModalService: BsModalService,
    private location: PlatformLocation,
    private router: Router,
    private componentFactoryResolver: ComponentFactoryResolver
  ) {
    super();
  }
  public static AllViews = 0;
  public viewIndex;
  @ViewChild("viewContainer", { read: ViewContainerRef, static: true })
  public viewContainer: ViewContainerRef;
  public headerText = "";

  @HostListener("window:popstate", ["$event"])
  public onPopState(_) {
    if (FullScreenDialogWrapperComponent.AllViews === this.viewIndex) {
      this.close();
    }
  }

  public ngOnInit() {
    FullScreenDialogWrapperComponent.AllViews += 1;
    this.viewIndex = FullScreenDialogWrapperComponent.AllViews;
    this.location.pushState(this.viewIndex, "modal_" + Date.now, null);

    const routerChangesSubscription = this.router.events.subscribe((c) => {
      for (let i = 1; i <= this.bsModalService.getModalsCount(); i++) {
        this.bsModalService.hide(i);
      }
    });
    this.addSubscription(routerChangesSubscription);
  }

  public ngOnDestroy() {}

  public close() {
    this.bsModalRef.hide();
    FullScreenDialogWrapperComponent.AllViews -= 1;
  }

  public addComponent<T>(component, headerText: string = ""): T {
    this.viewContainer.clear();
    const factory = this.componentFactoryResolver.resolveComponentFactory(
      component
    );
    this.headerText = headerText;
    return this.viewContainer.createComponent(factory).instance as T;
  }
}
