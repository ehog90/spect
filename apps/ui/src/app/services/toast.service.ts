import { Injectable, signal } from '@angular/core';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastConfig {
   /** Dismiss the toast when it is clicked. Defaults to true. */
   tapToDismiss?: boolean;
   /** Auto-dismiss delay in ms. 0 disables auto-dismiss. Defaults to 5000. */
   timeOut?: number;
}

export interface Toast {
   id: number;
   type: ToastType;
   message: string;
   title?: string;
   tapToDismiss: boolean;
}

/**
 * In-place replacement for ngx-toastr's `ToastrService`. API-compatible with the
 * call sites used in this app: `success | error | info | warning(message, title?, config?)`.
 * Toasts are rendered by {@link ToastContainerComponent}, mounted once in the app root.
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
   private static nextId = 0;
   private readonly defaultTimeOut = 5000;

   private readonly _toasts = signal<Toast[]>([]);
   public readonly toasts = this._toasts.asReadonly();

   public success(message: string, title?: string, config?: ToastConfig): number {
      return this.show('success', message, title, config);
   }

   public error(message: string, title?: string, config?: ToastConfig): number {
      return this.show('error', message, title, config);
   }

   public info(message: string, title?: string, config?: ToastConfig): number {
      return this.show('info', message, title, config);
   }

   public warning(message: string, title?: string, config?: ToastConfig): number {
      return this.show('warning', message, title, config);
   }

   public dismiss(id: number): void {
      this._toasts.update((toasts) => toasts.filter((toast) => toast.id !== id));
   }

   public clear(): void {
      this._toasts.set([]);
   }

   private show(type: ToastType, message: string, title?: string, config?: ToastConfig): number {
      const id = ToastService.nextId++;
      const toast: Toast = {
         id,
         type,
         message,
         title,
         tapToDismiss: config?.tapToDismiss ?? true,
      };

      // newestOnTop (matches the previous ngx-toastr default)
      this._toasts.update((toasts) => [toast, ...toasts]);

      const timeOut = config?.timeOut ?? this.defaultTimeOut;
      if (timeOut > 0) {
         setTimeout(() => this.dismiss(id), timeOut);
      }

      return id;
   }
}
