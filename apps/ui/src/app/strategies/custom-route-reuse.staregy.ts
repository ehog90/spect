import { ActivatedRouteSnapshot, DetachedRouteHandle, RouteReuseStrategy } from '@angular/router';

export class CustomRouteReuseStaregy extends RouteReuseStrategy {
   public handlers: { [key: string]: DetachedRouteHandle } = {};

   public shouldDetach(route: ActivatedRouteSnapshot): boolean {
      return true;
   }

   public store(route: ActivatedRouteSnapshot, handle: DetachedRouteHandle): void {
      this.handlers[CustomRouteReuseStaregy.calcKey(route)] = handle;
   }

   public shouldAttach(route: ActivatedRouteSnapshot): boolean {
      return !!route.routeConfig && !!this.handlers[CustomRouteReuseStaregy.calcKey(route)];
   }

   public retrieve(route: ActivatedRouteSnapshot): DetachedRouteHandle {
      if (!route.routeConfig) {
         return null;
      }
      return this.handlers[CustomRouteReuseStaregy.calcKey(route)];
   }

   public shouldReuseRoute(future: ActivatedRouteSnapshot, curr: ActivatedRouteSnapshot): boolean {
      return CustomRouteReuseStaregy.calcKey(curr) === CustomRouteReuseStaregy.calcKey(future);
   }

   public static calcKey(route: ActivatedRouteSnapshot) {
      let next = route;
      let url = '';
      while (next) {
         if (next.url) {
            url = next.url.join('/');
         }
         next = next.firstChild;
      }
      return url;
   }
}
