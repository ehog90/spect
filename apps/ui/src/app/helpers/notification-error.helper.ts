import { HttpErrorResponse } from '@angular/common/http';
import { NotificationErrorCode, NotificationErrorInfo } from '@app/types/notification.type';

export const notificationErrorMessages: Record<NotificationErrorCode, string> = {
   UNSUPPORTED_BROWSER: 'Ez a böngésző nem támogatja a push értesítéseket.',
   PERMISSION_BLOCKED:
      'Az értesítések engedélye le vannak tiltva a böngészőben. Engedélyezd a webhely beállításaiban, majd próbáld újra.',
   PERMISSION_DISMISSED: 'Az értesítési engedélykérést bezártad. Fogadd el az engedélykérést, majd próbáld újra.',
   SERVICE_WORKER_FAILED: 'Nem sikerült regisztrálni az értesítési service workert.',
   SUBSCRIPTION_FAILED: 'Nem sikerült feliratkozni a Firebase értesítésekre.',
   TOKEN_SAVE_FAILED: 'Nem sikerült elmenteni az értesítési tokent.',
   REGISTRATION_EXPIRED: 'Az értesítési regisztráció lejárt. Kapcsold be újra az értesítéseket.',
   SERVER_ERROR: 'A szerver hibát jelzett az értesítési beállítások mentésekor.',
   UNKNOWN: 'Ismeretlen hiba történt az értesítések kezelésekor.',
};

const firebaseErrorCodes: Record<string, NotificationErrorCode> = {
   'messaging/unsupported-browser': 'UNSUPPORTED_BROWSER',
   'messaging/indexed-db-unsupported': 'UNSUPPORTED_BROWSER',
   'messaging/permission-blocked': 'PERMISSION_BLOCKED',
   'messaging/permission-default': 'PERMISSION_DISMISSED',
   'messaging/failed-service-worker-registration': 'SERVICE_WORKER_FAILED',
   'messaging/token-subscribe-failed': 'SUBSCRIPTION_FAILED',
   'messaging/token-subscribe-no-token': 'SUBSCRIPTION_FAILED',
   'messaging/token-unsubscribe-failed': 'SUBSCRIPTION_FAILED',
   'messaging/token-update-failed': 'SUBSCRIPTION_FAILED',
   'messaging/fid-registration-failed': 'SUBSCRIPTION_FAILED',
   'messaging/fid-unregister-failed': 'SUBSCRIPTION_FAILED',
   'messaging/fid-registration-idb-schema-unavailable': 'SUBSCRIPTION_FAILED',
};

// Errors that will not change by retrying the registration
export const nonRetryableFirebaseErrorCodes: readonly string[] = [
   'messaging/unsupported-browser',
   'messaging/indexed-db-unsupported',
   'messaging/permission-blocked',
   'messaging/permission-default',
];

export class NotificationFailure extends Error {
   public readonly code: NotificationErrorCode;
   public readonly detail?: string;

   constructor(code: NotificationErrorCode, detail?: string) {
      super(code);
      this.name = 'NotificationFailure';
      this.code = code;
      this.detail = detail;
   }
}

export function toNotificationErrorInfo(err: unknown): NotificationErrorInfo {
   if (err instanceof NotificationFailure) {
      return buildInfo(err.code, err.detail);
   }
   if (err instanceof HttpErrorResponse) {
      if (err.status === 404) {
         return buildInfo('REGISTRATION_EXPIRED', `HTTP ${err.status}`);
      }
      return buildInfo('SERVER_ERROR', `HTTP ${err.status}`);
   }
   const code = (err as { code?: unknown } | null)?.code;
   if (typeof code === 'string') {
      if (code.startsWith('messaging/')) {
         return buildInfo(firebaseErrorCodes[code] ?? 'UNKNOWN', code);
      }
      if (code.startsWith('database/')) {
         return buildInfo('TOKEN_SAVE_FAILED', code);
      }
   }
   const message = err instanceof Error ? err.message : undefined;
   return buildInfo('UNKNOWN', message);
}

function buildInfo(code: NotificationErrorCode, detail?: string): NotificationErrorInfo {
   return { code, message: notificationErrorMessages[code], detail };
}
