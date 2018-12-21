import { PlatformLocation } from "@angular/common";
import { Injectable } from "@angular/core";

@Injectable()
export class ServiceWorkerService {
  private static firebaseServiceLocation = "/firebase-messaging-sw.js";
  public scope: string;

  constructor(private ploc: PlatformLocation) {
    this.scope = (this.ploc as any).location.origin;
  }

  public get serviceWorkerAvailable() {
    return "serviceWorker" in navigator;
  }
  public async unRegisterFirebaseService() {
    if (!this.serviceWorkerAvailable) {
      return;
    }
    const registrations = await navigator.serviceWorker.getRegistrations();
    for (const registration of registrations) {
      await registration.unregister();
      if (registration.active.scriptURL.startsWith(this.scope)) {
        await registration.unregister();
      }
    }
  }

  public async isFirebaseServiceRegistered(): Promise<boolean> {
    if (!this.serviceWorkerAvailable) {
      return Promise.resolve(false);
    }
    const registrations = await navigator.serviceWorker.getRegistrations();
    for (const registration of registrations) {
      if (
        registration.active.scriptURL ===
          this.scope + ServiceWorkerService.firebaseServiceLocation &&
        registration.active.state === "activated"
      ) {
        return Promise.resolve(true);
      }
    }
  }
}
